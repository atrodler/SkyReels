import React from 'react';
import './index.css';
import ReactDOM from 'react-dom/client';
import { QUERY_STALE_MS, QUERY_GC_MS } from './config';
import App from './App';
import { isSettingQuery } from './hooks/usePreferences';
import { AppStoreProvider } from './store/useAppStore';
import { ErrorBoundary } from './components/app/ErrorBoundary';
import { QueryClient, defaultShouldDehydrateQuery, type Query } from '@tanstack/react-query';
import { PersistQueryClientProvider, type PersistedClient, type Persister } from '@tanstack/react-query-persist-client';
import { get, set, del } from 'idb-keyval';
import { loadedQueryCacheKey, forgetOtherCaches } from './utils/queryCache';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { readResumeState } from './utils/resumeState';
import { reloadForNewVersion, whenReachable } from './utils/newVersion';


// A part of the app from a version that is no longer published: reload into the new one (utils/newVersion.ts).
// Only once the server answers: without a connection there is nothing to reload, and the part is asked for again.
window.addEventListener('vite:preloadError', () => {
  const failedAt = performance.now();
  void whenReachable().then(() => { if (performance.now() - failedAt < 1500) reloadForNewVersion(); });
});

/** Before the one retry: Bluesky's rate limit (429) says when it resets (`ratelimit-reset`, seconds since 1970);
 *  wait until then (at most 30 s), as the AT Protocol docs ask. Other errors keep TanStack's own delay. */
const retryDelay = (attempt: number, e: unknown) => {
  const error = e as { status?: number; headers?: Record<string, string> } | null;
  if (error?.status === 429) {
    const reset = Number(error.headers?.['ratelimit-reset']);
    return reset ? Math.min(Math.max(reset * 1000 - Date.now(), 1000), 30_000) : 5_000;
  }
  return Math.min(1000 * 2 ** attempt, 30_000);
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_MS,
      gcTime: QUERY_GC_MS,
      refetchOnWindowFocus: false,
      retry: 1,
      retryDelay: retryDelay,
    },
  },
});

/** Lists (feeds, profile posts, search, notifications…) are saved with their first page only: after a reload they
 *  start at the top and fetch the rest again anyway. The home feed being resumed (`utils/resumeState.ts`) keeps
 *  its pages up to the post on screen and one more, so the app can come back to it. Saving runs after every change
 *  (at most once a second), so a long scroll no longer writes hundreds of posts each time. Never changes the live
 *  cache: the dehydrated data is shared with it, so trimmed lists are new objects. */
/** A saved list: its pages and what each page was asked with. */
type Pages = { pages: { posts?: { id?: string }[] }[]; pageParams: unknown[] };

const trimForSaving = (client: PersistedClient): PersistedClient => {
    const resume = readResumeState();
    const resumeFeed = resume ? resume.feedUri || 'following' : null;
    const queries = client.clientState.queries.map((q) => {
        const data = q.state?.data as Pages | undefined;
        if (!data || !Array.isArray(data.pages) || !Array.isArray(data.pageParams) || data.pages.length <= 1) return q;
        let keep = 1;
        if (q.queryKey[0] === 'timeline' && q.queryKey[1] === resumeFeed && resume?.postId) {
            const at = data.pages.findIndex((page) => page?.posts?.some((post) => post?.id === resume.postId));
            keep = at < 0 ? data.pages.length : at + 2;
        }
        if (keep >= data.pages.length) return q;
        return { ...q, state: { ...q.state, data: { pages: data.pages.slice(0, keep), pageParams: data.pageParams.slice(0, keep) } } };
    });
    return { ...client, clientState: { ...client.clientState, queries } };
};

// Lists that are only seen while open (a profile's posts, search results, comments, followers, a chat) leave
// memory 30 min after they were last shown, not 24 h: a long session visits many of them. Opening one again
// after that loads it as on a first visit.
for (const key of ['authorFeed', 'searchUsers', 'searchPosts', 'searchFeeds', 'searchTopUsers', 'searchTopFeeds', 'postComments', 'followers', 'following', 'chatMessages']) {
    queryClient.setQueryDefaults([key], { gcTime: 30 * 60 * 1000 });
}
// Two small queries per post seen (its social pill and its same-author thread): only for the post on screen, so
// they leave memory 10 min after it was shown, not 24 h (a long session sees hundreds of posts).
for (const key of ['selfThread', 'postSocial', 'likedByFollows']) {
    queryClient.setQueryDefaults([key], { gcTime: 10 * 60 * 1000 });
}

/** Never saved on the device (owner 2026-12-16: the app got slow after a while). They are per post / per search /
 *  per person and only useful while open; saved, they grew with every post seen (real posts weigh ~8 kB each) and
 *  the whole cache is turned into text on every save, on the main thread, while posts slide. */
const NOT_SAVED = new Set(['selfThread', 'postSocial', 'likedByFollows', 'identity', 'postComments', 'chatMessages', 'followers', 'following',
    'suggestedPeoplePages', 'suggestedStarterPackPages', 'searchUsers', 'searchPosts', 'searchFeeds', 'searchTopUsers', 'searchTopFeeds', 'hiddenPostsPreview']);
/** One per picture seen, nearly always "no mark": only the marks found are worth keeping. */
const isEmptyLook = (query: Query) => query.queryKey[0] === 'aiLook' && !query.state.data;
const shouldSaveQuery = (query: Query) => defaultShouldDehydrateQuery(query) && !isEmptyLook(query) && !query.meta?.ahead && !NOT_SAVED.has(String(query.queryKey[0]));

// One saved cache per account (utils/queryCache.ts); the shared one of before and signed-out accounts' go.
forgetOtherCaches().catch(() => {});

const storagePersister = createAsyncStoragePersister({
    key: loadedQueryCacheKey(),
    storage: {
        getItem: async (key) => await get(key),
        setItem: async (key, value) => await set(key, value),
        removeItem: async (key) => await del(key),
    },
    // Keep dates as dates. Plain JSON turns them into strings, so after the browser reloaded the
    // app (e.g. a phone discarding it in the background) `prefs.birthDate.toLocaleDateString`
    // crashed the whole app. `this[key]` is the value before Date.toJSON runs.
    serialize: (client) => JSON.stringify(trimForSaving(client), function (this: Record<string, unknown>, key: string, value: unknown) {
        const original = this[key];
        return original instanceof Date ? { __date: isNaN(original.getTime()) ? null : original.toISOString() } : value;
    }),
    deserialize: (text) => JSON.parse(text, (_key, value) =>
        value && typeof value === 'object' && '__date' in value && Object.keys(value).length === 1
            ? new Date(value.__date ?? NaN)
            : value),
});

/** Turning the cache into text stops the page for a moment: only in a free one, never in the middle of a swipe (within a
 *  second at most). The latest cache wins. */
let toSave: PersistedClient | null = null;
const save = () => { const client = toSave; toSave = null; if (client) storagePersister.persistClient(client); };
// Leaving the app: at once, a phone may close it.
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
const indexedDBPersister: Persister = {
    ...storagePersister,
    persistClient: (client) => {
        const isWaiting = !!toSave;
        toSave = client;
        if (isWaiting) return;
        if ('requestIdleCallback' in window) requestIdleCallback(save, { timeout: 1000 }); else setTimeout(save, 100);
    },
};

/** Changing it discards every cache saved on devices. 'dates-1': caches from before dates were kept as dates.
 *  'avatar-1' (2026-12-18): saved people still had photos drawn by ui-avatars.com instead of the generic one.
 *  'verified-1' (2026-12-27): saved people didn't say whether they are verified. */
const PERSIST_BUSTER = 'verified-1';

// The installed app stays upright on a phone and turns on a tablet (owner 2026-12-27): a manifest says one thing for every
// device, so there are two, equal but for that.
if (Math.min(screen.width, screen.height) >= 600) document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/manifest-tablet.webmanifest');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: indexedDBPersister, buster: PERSIST_BUSTER, dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery } }}
          onSuccess={() => queryClient.invalidateQueries({ predicate: q => isSettingQuery(q.queryKey) })}
      >
        <AppStoreProvider>
          <App />
        </AppStoreProvider>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => {
        console.error('Service worker registration failed', err);
      });
  });
}

// Development only (`npm run dev`): when a phone puts the page in the background
// it drops Vite's live connection, and on return Vite reloads the whole page —
// the app started from scratch every time it came back. A disconnect while the
// page is hidden, or right after it shows again, no longer reloads (that page
// just stops getting live updates; reload it by hand to get new code). Stopping
// or restarting the dev server while you look at the page still reloads it.
if (import.meta.hot) {
  let shownAt = -Infinity;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') shownAt = performance.now();
  });
  import.meta.hot.on('vite:ws:disconnect', () => {
    const backgrounded = document.visibilityState !== 'visible' || performance.now() - shownAt < 5000;
    // Vite waits for this listener before reloading: never finishing skips the reload.
    if (backgrounded) return new Promise<void>(() => {});
  });
}

// ?feedcheck: why Bluesky's "Video" feed brings the same posts on this device (services/feedCheck.ts).
if (new URLSearchParams(location.search).has('feedcheck')) import('./services/feedCheck').then((m) => m.openFeedCheck()).catch(() => {});
