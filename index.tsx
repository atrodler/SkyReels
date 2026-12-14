import React from 'react';
import './index.css';
import ReactDOM from 'react-dom/client';
import { validateEnv } from './services/env';
import { QUERY_STALE_MS, QUERY_GC_MS } from './config';
import App from './App';
import { isSettingQuery } from './hooks/usePreferences';
import { AppStoreProvider } from './store/useAppStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { get, set, del } from 'idb-keyval';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';

validateEnv();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_MS,
      gcTime: QUERY_GC_MS,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const indexedDBPersister = createAsyncStoragePersister({
    storage: {
        getItem: async (key) => await get(key),
        setItem: async (key, value) => await set(key, value),
        removeItem: async (key) => await del(key),
    },
    // Keep dates as dates. Plain JSON turns them into strings, so after the browser reloaded the
    // app (e.g. a phone discarding it in the background) `prefs.birthDate.toLocaleDateString`
    // crashed the whole app. `this[key]` is the value before Date.toJSON runs.
    serialize: (client) => JSON.stringify(client, function (this: any, key: string, value: unknown) {
        const original = this[key];
        return original instanceof Date ? { __date: isNaN(original.getTime()) ? null : original.toISOString() } : value;
    }),
    deserialize: (text) => JSON.parse(text, (_key, value) =>
        value && typeof value === 'object' && '__date' in value && Object.keys(value).length === 1
            ? new Date(value.__date ?? NaN)
            : value),
});

/** Changing it discards every cache saved on devices. 'dates-1': caches from before dates were kept as dates. */
const PERSIST_BUSTER = 'dates-1';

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
          persistOptions={{ persister: indexedDBPersister, buster: PERSIST_BUSTER }}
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
