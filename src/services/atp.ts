import { isAutomated, tickOf } from '../utils/verification';
import { emptyLookup, feedRuleRefs } from '../utils/feedRules';
import { Agent, CredentialSession, RichText } from '@atproto/api';
import type { AtpSessionData, BlobRef, AppBskyActorDefs, AppBskyEmbedRecordWithMedia, AppBskyFeedPost, AppBskyRichtextFacet, AppBskyFeedDefs, AppBskyGraphDefs, AppBskyNotificationListNotifications, AppBskyFeedPostgate, ChatBskyConvoDefs } from '@atproto/api';
import { Post, User, Comment, Notification, NotificationPost, Conversation, ChatMessage, ErrorLike } from '../types';
import { formatRelativeTime, mapProfileToUser, mapPostToLocal, mapComment, mapForSignedOut } from './mappers';
import { toChatMessages, toConversation } from './chatMappers';
import { logger } from './logger';
import { bskyFeedHeaders, rememberFeedOrigin, sendFeedInteraction } from './feedFeedback';
import { readDeviceSettings } from '../utils/deviceSettings';
import { withDeviceIds } from './deviceIds';
import * as oauth from './oauth';
import { clearPhoneAlerts } from './phoneAlerts';
import { offStatusOf, setAccountOff, type OffStatus } from './accountOff';
import { DEFAULT_AVATAR } from '../utils/defaultAvatar';
import { accessFromJwt, type AccessLevel } from './accountAccess';
import { reloadAtHome } from '../utils/queryCache';
import { fitImage, POST_IMAGE_MAX_BYTES, LINK_THUMB_MAX_BYTES } from '../utils/fitImage';

const SERVICE = 'https://bsky.social';
const PUBLIC_SERVICE = 'https://public.api.bsky.app';

// Bluesky replaces the refresh token on every renewal, so each new one must be
// stored or the next launch starts with an old token that may be rejected.
// Only updates accounts that are still stored: a late renewal must not bring
// back an account that was logged out.
const passwordSession = () => new CredentialSession(new URL(SERVICE), undefined, (event, session) => {
    if (event !== 'update' || !session) return;
    const sessions = getStoredSessions();
    if (!sessions.some(s => s.did === session.did)) return;
    saveSessions(sessions.map(s => (s.did === session.did ? { ...s, ...session } : s)));
});

/** The signed-in account's session behind the shared agent: an app-password session (`CredentialSession`) or a
 *  "Sign in with Bluesky" one (OAuth, `services/oauth.ts`). The agent stays the same object for the whole page,
 *  so modules can keep importing it. */
interface SessionLike {
    readonly did?: string;
    fetchHandler(path: `/${string}`, init?: RequestInit): Promise<Response>;
}
class AccountSession implements SessionLike {
    current: SessionLike = passwordSession();
    get did() { return this.current.did; }
    /** Requests to Bluesky's services carry the device and session ids its app sends (deviceIds.ts). */
    fetchHandler(path: `/${string}`, init?: RequestInit) {
        // A feed is always asked to the server, never taken from the browser's own copy of an earlier answer.
        const fresh: RequestInit | undefined = /^\/xrpc\/app\.bsky\.feed\.get(Feed|Timeline)\?/.test(path) ? { ...init, cache: 'no-store' } : init;
        const answer = this.current.fetchHandler(path, withDeviceIds(path, fresh));
        // My own account refused (somebody else's is a 400): it was turned off while the app was open.
        void answer.then((res) => res.status === 401 && this.did ? res.clone().json().then((said) => noteAccountOff(offStatusOf(said))) : undefined).catch(() => { /* the caller sees the failure */ });
        return answer;
    }
    /** The account's own server (PDS): where its data lives and video service tokens are made for. */
    async pdsUrl(): Promise<URL> {
        const c = this.current as SessionLike & { getTokenInfo?: () => Promise<{ aud: string }> };
        if (c instanceof CredentialSession) return c.pdsUrl ?? c.serviceUrl;
        if (typeof c.getTokenInfo === 'function') return new URL((await c.getTokenInfo()).aud); // OAuth: the PDS the tokens are for
        return new URL(SERVICE);
    }
}
/** No account (owner 2027-01-02, docs/specs/signed-out.md): what Bluesky gives to everybody, from its public address. */
const publicSession: SessionLike = {
    fetchHandler: (path, init) => fetch(`${/^\/xrpc\/com\.atproto\.server\./.test(path) ? SERVICE : PUBLIC_SERVICE}${path}`, init),
};
const noteAccountOff = (status?: OffStatus) => { if (status) setAccountOff(status); };
/** What everybody sees of an account: turned off (and why), there, or unknown (no connection). */
const publicStatus = async (did: string): Promise<OffStatus | 'there' | undefined> => {
    try {
        const res = await publicSession.fetchHandler(`/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`, { cache: 'no-store' });
        return res.ok ? 'there' : offStatusOf(await res.json());
    } catch { return undefined; }
};
/** Why a stored account couldn't be resumed, when it is because it was turned off. */
const offReason = async (e: unknown, did: string): Promise<OffStatus | undefined> => {
    const status = offStatusOf(e) ?? await publicStatus(did);
    return status === 'there' ? undefined : status;
};
/** The account turned off somewhere else is on again. */
export const ownAccountIsBack = async () => !!agent.did && await publicStatus(agent.did) === 'there';
const accountSession = new AccountSession();
/** The address of the account's own server. */
export const accountServer = async () => (await accountSession.pdsUrl()).host;

/** The shared client (`Agent`, as the AT Protocol docs say; `BskyAgent` is deprecated). `agent.did` is the
 *  signed-in account, or undefined before sign-in. */
export const agent = new Agent(accountSession);

let hasNoAccount = false;
/** The app is open without an account: everything public works, and what needs one asks to sign in (`requireAccount` in
 *  services/signIn.ts). Never while the session is being resumed, nor when a stored one couldn't be. */
export const isSignedOut = () => hasNoAccount && !agent.did;
/** This page was opened without an account (also just after signing in, until it loads again). */
export const openedSignedOut = () => hasNoAccount;
/** There is someone to ask as: an account, or nobody on purpose. */
const canRead = () => !!agent.did || hasNoAccount;

/** A request with only the headers given (services/feedCheck.ts compares them). */
export const askPlainly = (path: `/${string}`, init: RequestInit) => accountSession.current.fetchHandler(path, init);

/** What the signed-in session may do with the account (main password, app password or Sign in with Bluesky). */
export const sessionAccess = (): AccessLevel => {
    if (getStoredSessions().find((s) => s.did === agent.did)?.oauth) return 'oauth';
    const c = accountSession.current;
    return accessFromJwt(c instanceof CredentialSession ? c.session?.accessJwt : undefined);
};

/** After the handle changed: the stored session keeps the new one (the account list shows it). */
export const rememberOwnHandle = (handle: string) => {
    saveSessions(getStoredSessions().map((s) => (s.did === agent.did ? { ...s, handle } : s)));
};

/** The signed-in account's handle, as stored with its session. */
export const currentHandle = (): string | undefined => getStoredSessions().find((s) => s.did === agent.did)?.handle;

/**
 * The signed-in account while its profile hasn't loaded (or failed to): only what the session knows, its DID and
 * handle, nothing invented. Screens use it so they never have to handle a missing user.
 */
export const signedInUser = (): User => {
    const handle = currentHandle() ?? '';
    return { id: agent.did ?? '', handle, displayName: handle, avatarUrl: DEFAULT_AVATAR, followers: 0, following: 0 };
};

/**
 * The device's languages as Bluesky's app takes them by default (social-app `deviceLanguageCodes`): the
 * plain language codes, in order, once each ("es-AR, es, en-US" → "es,en").
 */
const deviceLanguageCodes = (): string[] => {
    const tags = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
    const fix: Record<string, string> = { in: 'id', iw: 'he', ji: 'yi' };
    const codes = tags.filter(Boolean).map((t) => { const c = t.split('-')[0].toLowerCase(); return fix[c] ?? c; });
    return [...new Set(codes)];
};

/**
 * Settings → Languages: feeds that support it only return these languages. Like Bluesky's app, every
 * request says them; with none chosen, the device's languages (Bluesky's default) — never the browser's
 * own header with regions and weights, which feeds read differently (owner 2026-12-13: a feed showed
 * other things than in Bluesky).
 */
export const applyContentLanguages = (languages: string[]) => {
    const langs = languages.length ? languages : deviceLanguageCodes();
    if (langs.length) agent.setHeader('Accept-Language', langs.join(','));
    else agent.unsetHeader('Accept-Language');
};
applyContentLanguages(readDeviceSettings().contentLanguages);

/** Settings → Moderation services: their labels come back with posts. */
export const applyLabelers = (dids: string[]) => {
    const current = agent.labelers.join(',');
    if (current !== dids.join(',')) agent.configureLabelers(dids);
};

export const PROXY_CHAT_DID = 'did:web:api.bsky.chat#bsky_chat';

// -- SESSION MANAGEMENT --

const SESSIONS_STORAGE_KEY = 'SKYREELS_SESSIONS';
const ACTIVE_DID_STORAGE_KEY = 'SKYREELS_ACTIVE_DID';

/** An account kept on the device: an app-password session (Bluesky's tokens, renewed as they change) or a
 *  Sign in with Bluesky one (`oauth: true`; its tokens live in the OAuth library's storage). */
type StoredSession = { did: string; handle?: string; oauth?: boolean } & Partial<AtpSessionData>;

const getStoredSessions = (): StoredSession[] => {
    try {
        const sessions = localStorage.getItem(SESSIONS_STORAGE_KEY);
        return sessions ? JSON.parse(sessions) : [];
    } catch {
        localStorage.removeItem(SESSIONS_STORAGE_KEY);
        return [];
    }
};

const saveSessions = (sessions: StoredSession[]) => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
};

export const getActiveDid = () => localStorage.getItem(ACTIVE_DID_STORAGE_KEY);

const setActiveDid = (did: string) => {
    // Another account's alerts aren't this one's.
    if (getActiveDid() && getActiveDid() !== did) clearPhoneAlerts('');
    localStorage.setItem(ACTIVE_DID_STORAGE_KEY, did);
};

export const listSessions = () => getStoredSessions();

/** Restores the active account's session (or the first stored one when the
 *  active account isn't stored). Returns false if there is none (the app then opens
 *  without an account, `isSignedOut`) or it can't be resumed. It never falls back to a different account after a failure: the
 *  user could end up posting as someone else without noticing. */
export const resumeSession = async () => {
    // Coming back from Bluesky's sign-in page: that account is the one to use (also when it was added as another one).
    if (oauth.isSignInReturn()) {
        try {
            await finishBlueskySignIn();
            return true;
        } catch (e) {
            logger.error("Sign in with Bluesky failed", e);
            // Cancelled or failed: carry on with the accounts already signed in, if any.
        }
    }

    const sessions = getStoredSessions();
    const activeDid = getActiveDid();
    
    if (sessions.length > 0) {
        const session = sessions.find(s => s.did === activeDid) || sessions[0];
        try {
            if (session.oauth) {
                accountSession.current = await oauth.restoreSession(session.did);
            } else {
                const password = passwordSession();
                accountSession.current = password;
                await password.resumeSession(session as AtpSessionData);
                // Signed in all the same, but the server says that it is turned off.
                if (password.session?.active === false) noteAccountOff(offStatusOf({ message: password.session.status }));
            }
            setActiveDid(session.did);
            return true;
        } catch (e) {
            logger.error("Resume session failed", e);
            const status = await offReason(e, session.did);
            if (!status) return false;
            // No session to have, but still this account: the app says why, over what everybody can see (docs/specs/signed-out.md).
            accountSession.current = { did: session.did, fetchHandler: publicSession.fetchHandler };
            setActiveDid(session.did);
            setAccountOff(status);
            return true;
        }
    }
    accountSession.current = publicSession;
    hasNoAccount = true;
    mapForSignedOut();
    return false;
};

/** Whether "Sign in with Bluesky" can be offered where the app is open (`services/oauth.ts`). */
export const blueskySignInAvailable = oauth.oauthAvailable;

/** Goes to Bluesky's own sign-in page; the app is loaded again when it comes back (`resumeSession`). */
export const signInWithBluesky = () => oauth.startSignIn();

/** Stores the account that just signed in on Bluesky's page and makes it the active one. */
const finishBlueskySignIn = async () => {
    const session = await oauth.finishSignIn();
    accountSession.current = session;
    let handle: string | undefined;
    try { handle = (await agent.com.atproto.repo.describeRepo({ repo: session.did })).data.handle; } catch { /* shown from the profile anyway */ }
    const sessions = getStoredSessions().filter(s => s.did !== session.did);
    sessions.push({ did: session.did, handle, oauth: true });
    saveSessions(sessions);
    setActiveDid(session.did);
};

/** Signs in with a password. With two-factor sign-in on, the first try throws `error: 'AuthFactorTokenRequired'`
 *  (Bluesky has emailed a code) and the second passes that code as `authFactorToken`. */
export const loginToBluesky = async (identifier: string, password: string, authFactorToken?: string) => {
    try {
        const session = passwordSession();
        const res = await session.login({ identifier, password, authFactorToken: authFactorToken || undefined });
        accountSession.current = session;
        if (res.success) {
            const sessions = getStoredSessions();
            const filtered = sessions.filter(s => s.did !== res.data.did);
            filtered.push(res.data);
            saveSessions(filtered);
            setActiveDid(res.data.did);
        }
        return res;
    } catch (e) {
        const err = e as ErrorLike;
        throw Object.assign(new Error(err!.message || "Login failed"), { error: err?.error });
    }
};

/** Makes `did` the active account. The caller must reload the page afterwards.
 *  The session is checked on a separate agent: resuming it on the shared one
 *  would send requests as `did` while the UI still shows the current account,
 *  and would leave it that way if the switch failed. */
export const switchAccount = async (did: string) => {
    const sessions = getStoredSessions();
    const target = sessions.find(s => s.did === did);
    if (!target) return false;

    try {
        if (target.oauth) await oauth.restoreSession(did);
        else await passwordSession().resumeSession(target as AtpSessionData);
        setActiveDid(did);
        return true;
    } catch (e) {
        logger.error("Switch account failed", e);
        // Turned off: it is opened, and the app says so.
        if (!await offReason(e, did)) return false;
        setActiveDid(did);
        return true;
    }
};

/** Makes an app-password session's tokens useless. `fetch` and not the shared agent: the account may not be the active one. */
const endPasswordSession = async (refreshJwt: string) => {
    const res = await fetch(`${SERVICE}/xrpc/com.atproto.server.deleteSession`, {
        method: 'POST', headers: { Authorization: `Bearer ${refreshJwt}` }, signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`deleteSession ${res.status}`);
};

export const logout = async (did?: string) => {
    const targetDid = did || agent.did;
    if (!targetDid) return;

    const sessions = getStoredSessions();
    const filtered = sessions.filter(s => s.did !== targetDid);
    saveSessions(filtered);
    // End the session on Bluesky's side too (best effort, offline still signs out here).
    const target = sessions.find(s => s.did === targetDid);
    try {
        if (target?.oauth) await oauth.revokeSession(targetDid);
        else if (target?.refreshJwt) await endPasswordSession(target.refreshJwt);
    } catch (e) { logger.error("Bluesky sign-out failed", e); }

    if (filtered.length > 0) {
        if (targetDid === agent.did) {
            // Reload so the UI and the agent move to the next account together.
            setActiveDid(filtered[0].did);
            reloadAtHome();
        }
    } else {
        localStorage.removeItem(ACTIVE_DID_STORAGE_KEY);
        clearPhoneAlerts('');
        reloadAtHome();
    }
};

// -- DATA FETCHING --

/** People as every list shows them: without an account, not those who ask to be seen only by people signed in. */
export const mapPeople = (profiles: Parameters<typeof mapProfileToUser>[0][]): User[] => profiles.map(mapProfileToUser).filter((u) => u.accountStatus !== 'signedInOnly');

export const getProfile = async (handle: string): Promise<User | null> => {
    if (!canRead() || !handle) return null;
    try {
        const res = await agent.getProfile({ actor: handle });
        const user = mapProfileToUser(res.data);
        rememberProfile(user);
        return user;
    } catch (e) {
        const status = offStatusOf(e);
        if (!status) return null;
        // Its profile can't be read: a stand-in that says why (never remembered, so it is asked again next time).
        let did = handle.startsWith('did:') ? handle : '';
        if (!did) { try { did = (await agent.resolveHandle({ handle })).data.did; } catch { /* the handle is gone too */ } }
        const name = handle.startsWith('did:') ? '' : handle;
        return {
            id: did || handle, handle: name, displayName: name.split('.')[0], avatarUrl: DEFAULT_AVATAR,
            description: '', bannerUrl: undefined, followers: 0, following: 0, accountStatus: status,
        };
    }
}

/** What the code reads from an error Bluesky's client threw (`XRPCError`: status, error name, message). */

/*
 * Profiles read in the last minutes, in memory only (owner 2026-12-18): the author of a post that stays on screen a
 * moment is read ahead (`prefetchProfile`; for posts with photos or videos the social pill already reads it), so
 * their profile card opens with its bio, photo and counts. At most PROFILE_CACHE_MAX people, each kept
 * PROFILE_CACHE_MS; never saved on the device; forgotten when I follow or unfollow someone.
 */
const PROFILE_CACHE_MAX = 40;
const PROFILE_CACHE_MS = 5 * 60_000;
const profileCache = new Map<string, { user: User; at: number }>();
const profileLoading = new Map<string, Promise<User | null>>();
const rememberProfile = (user: User | null) => {
    if (!user?.id) return;
    const entry = { user, at: Date.now() };
    for (const key of [user.id, user.handle]) { if (key) { profileCache.delete(key); profileCache.set(key, entry); } }
    while (profileCache.size > PROFILE_CACHE_MAX * 2) profileCache.delete(profileCache.keys().next().value!);
};
/** A profile read in the last few minutes (by did or handle), or null. */
export const recentProfile = (actor: string | undefined): User | null => {
    const hit = actor ? profileCache.get(actor) : undefined;
    return hit && Date.now() - hit.at < PROFILE_CACHE_MS ? hit.user : null;
};
/** Reads a profile ahead of time, once (a read already under way is shared). */
export const prefetchProfile = (actor: string | undefined): Promise<User | null> => {
    if (!actor) return Promise.resolve(null);
    const known = recentProfile(actor);
    if (known) return Promise.resolve(known);
    let loading = profileLoading.get(actor);
    if (!loading) {
        loading = getProfile(actor).finally(() => profileLoading.delete(actor));
        profileLoading.set(actor, loading);
    }
    return loading;
};

export const getCurrentUserProfile = async (): Promise<User | null> => {
    if (!agent.did) return null;
    const me = await getProfile(agent.did);
    if (me?.accountStatus !== 'deactivated' && me?.accountStatus !== 'suspended') return me;
    setAccountOff(me.accountStatus);
    return { ...me, ...signedInUser() };
}

/** Fetches the next page of posts. When `feedUri` is an `at://` URI the
 *  custom feed generator endpoint is used; otherwise falls back to the
 *  authenticated user's Following timeline. */
/** A reposted reply: the post that starts its thread, so the feed can say "Reply in @x's thread" and open it
 *  (quotes design Q1 case 12, owner 2026-12-16). Bluesky sends the thread's root with the feed item. */
const withThreadRoot = (p: Post, item: AppBskyFeedDefs.FeedViewPost) => {
    const root = item.reply?.root as AppBskyFeedDefs.PostView | undefined;
    if (!item.post?.record?.reply || !root || root.uri === item.post.uri) return;
    if (root.$type === 'app.bsky.feed.defs#postView' || (!root.$type && root.record && root.author)) p.threadRoot = mapPostToLocal(root);
};

export const getTimeline = async (cursor?: string, feedUri?: string): Promise<{ posts: Post[], cursor?: string }> => {
    if (!canRead()) return { posts: [] };
    // Validation to prevent InvalidRequest
    if (feedUri && feedUri.startsWith('at://')) {
        // Bluesky's own feeds also get the account's interests and time zone, as in its app.
        const res = await agent.app.bsky.feed.getFeed({
            feed: feedUri,
            cursor: cursor || undefined,
            limit: 20
        }, { headers: await bskyFeedHeaders(feedUri) });
        const reqId = (res.data as { reqId?: string }).reqId;
        const posts = res.data.feed.map((item) => {
            const p = mapPostToLocal(item.post);
            // Kept so what the user sees / likes is told back to this feed (feedFeedback.ts).
            p.feedOrigin = { feedUri, ...(item.feedContext ? { feedContext: item.feedContext } : {}), ...(reqId ? { reqId } : {}) };
            rememberFeedOrigin(p.uri, p.feedOrigin);
            if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
                p.repostedBy = mapProfileToUser((item.reason as AppBskyFeedDefs.ReasonRepost).by);
                withThreadRoot(p, item);
            }
            return p;
        });
        return { posts, cursor: res.data.cursor };
    } else {
        const res = await agent.getTimeline({
            cursor: cursor || undefined,
            limit: 20
        });
        const me = agent.did;
        const posts = res.data.feed.map((item) => {
            const p = mapPostToLocal(item.post);
            if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
                p.repostedBy = mapProfileToUser((item.reason as AppBskyFeedDefs.ReasonRepost).by);
                withThreadRoot(p, item);
            }
            // Newest first in "Time": a repost counts from when it was reposted, like in Bluesky.
            p.feedSortAt = (item.reason as AppBskyFeedDefs.ReasonRepost | undefined)?.indexedAt || item.post?.indexedAt || (item.post?.record as PostRecord | undefined)?.createdAt;
            // Replies: who they answer, for the "hide replies" options of this feed.
            const parentAuthor = (item.reply?.parent as AppBskyFeedDefs.PostView | undefined)?.author ?? (item.post?.record?.reply ? undefined : null);
            if (parentAuthor !== null) {
                p.feedReply = {
                    parentAuthorDid: parentAuthor?.did,
                    parentAuthorFollowed: !!parentAuthor && (parentAuthor.did === me || !!parentAuthor.viewer?.following),
                };
            }
            return p;
        });
        return { posts, cursor: res.data.cursor };
    }
}

export const getAuthorFeed = async (actor: string, filter: string = 'posts_no_replies', cursor?: string) => {
    if (!canRead() || !actor) return { posts: [] };
    // The Posts tab starts with the pinned post (Bluesky sends it first, marked with reasonPin).
    const res = await agent.getAuthorFeed({ actor, cursor: cursor || undefined, filter, limit: 20, includePins: filter === 'posts_no_replies' });
    const posts = res.data.feed.map((item) => {
        const p = mapPostToLocal(item.post);
        if (item.reason?.$type === 'app.bsky.feed.defs#reasonPin') p.isPinned = true;
        if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
            p.repostedBy = mapProfileToUser((item.reason as AppBskyFeedDefs.ReasonRepost).by);
            withThreadRoot(p, item);
        }
        // A reply (Replies tab): the post it answers, shown above it. Bluesky sends a notFound /
        // blocked view when that post is gone or hidden from me.
        if (item.post?.record?.reply) {
            const parent = item.reply?.parent, root = item.reply?.root;
            const isView = (v: { $type?: string; record?: unknown; author?: unknown } | undefined): v is AppBskyFeedDefs.PostView => !!v && (v.$type === 'app.bsky.feed.defs#postView' || (!v.$type && !!v.record && !!v.author));
            const parentPost = isView(parent) ? mapPostToLocal(parent) : null;
            const threadAuthor = isView(root) && parentPost && root.uri !== (parent as AppBskyFeedDefs.PostView).uri
                ? (root.author?.displayName || root.author?.handle) : undefined;
            p.replyParent = { post: parentPost, threadAuthor };
        }
        return p;
    });
    return { posts, cursor: res.data.cursor };
}

export const getPostByUri = async (uri: string): Promise<Post | null> => {
    if (!canRead() || !uri) return null;
    try {
        const res = await agent.getPosts({ uris: [uri] });
        if (res.data.posts.length > 0) {
            const post = mapPostToLocal(res.data.posts[0]);
            return post.author.accountStatus ? null : post;
        }
        return null;
    } catch {
        return null;
    }
}

/** Up to 25 posts at once, in the order asked; the ones gone are left out. */
export const getPostsByUris = async (uris: string[]): Promise<Post[]> => {
    if (!uris.length) return [];
    const res = await agent.getPosts({ uris });
    const found = new Map(res.data.posts.map((p) => [p.uri, mapPostToLocal(p)]));
    return uris.flatMap((u) => found.get(u) ?? []);
};

// -- INTERACTIONS --

export const likePost = async (uri: string, cid: string) => {
    if (!agent.did) return;
    try {
        const res = await agent.like(uri, cid);
        sendFeedInteraction(uri, 'interactionLike');
        return res;
    } catch (e) {
        logger.error('Failed to like post', e);
        throw e;
    }
}

export const unlikePost = async (likeUri: string) => {
    if (!agent.did) return;
    try {
        return await agent.deleteLike(likeUri);
    } catch (e) {
        logger.error('Failed to unlike post', e);
        throw e;
    }
}

export const repostPost = async (uri: string, cid: string) => {
    if (!agent.did) return;
    try {
        const res = await agent.repost(uri, cid);
        sendFeedInteraction(uri, 'interactionRepost');
        return res;
    } catch (e) {
        logger.error('Failed to repost', e);
        throw e;
    }
}

export const deleteRepost = async (repostUri: string) => {
    if (!agent.did) return;
    try {
        return await agent.deleteRepost(repostUri);
    } catch (e) {
        logger.error('Failed to delete repost', e);
        throw e;
    }
}

/** A picture's size, so Bluesky can reserve its room before it loads. */
const imageAspectRatio = async (file: File): Promise<{ aspectRatio?: { width: number; height: number } }> => {
    try {
        const bmp = await createImageBitmap(file);
        const out = { aspectRatio: { width: bmp.width, height: bmp.height } };
        bmp.close();
        return out;
    } catch { return {}; }
};

const VIDEO_SERVICE = 'https://video.bsky.app';

/**
 * Uploads a video through Bluesky's video service (it checks and converts it, then stores it on my
 * server): a service token from my server, the upload, then wait for the job. Returns the blob to
 * embed. Throws (with Bluesky's message) on failure.
 */
/** What Bluesky's video service answers about an upload job. `blob` is the finished video, as JSON. */
type VideoJob = { jobId?: string; state?: string; error?: string; message?: string; blob?: BlobRef; jobStatus?: VideoJob };
const uploadVideo = async (file: File): Promise<BlobRef> => {
    if (!agent.did) throw new Error('Not signed in');
    const did = agent.did;
    const pdsHost = await accountServer();
    const { data: auth } = await agent.com.atproto.server.getServiceAuth({
        aud: `did:web:${pdsHost}`, lxm: 'com.atproto.repo.uploadBlob', exp: Math.floor(Date.now() / 1000) + 60 * 30,
    });
    const name = `${Date.now()}.${(file.type.split('/')[1] || 'mp4').replace('quicktime', 'mov')}`;
    const up = await fetch(`${VIDEO_SERVICE}/xrpc/app.bsky.video.uploadVideo?did=${encodeURIComponent(did)}&name=${encodeURIComponent(name)}`, {
        method: 'POST', headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': file.type || 'video/mp4' }, body: file,
    });
    let job: VideoJob = await up.json().catch(() => ({}));
    // Uploaded before: the service answers 409 with the same job.
    if (!up.ok && !(up.status === 409 && job?.jobId)) throw new Error(job?.message || 'The video could not be uploaded');
    job = job.jobStatus ?? job;
    for (let i = 0; i < 180 && !job.blob; i++) {
        if (job.state === 'JOB_STATE_FAILED') throw new Error(job.error || job.message || 'The video could not be processed');
        await new Promise((r) => setTimeout(r, 1000));
        const res = await fetch(`${VIDEO_SERVICE}/xrpc/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(job.jobId!)}`);
        const body: VideoJob = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.message || 'The video could not be processed');
        job = body.jobStatus ?? body;
    }
    if (!job.blob) throw new Error('The video took too long to process');
    return job.blob;
};

/** Creates a post, optionally with images, a quote, and/or a reply context.
 *  Images are uploaded as blobs first; the resulting refs are embedded in
 *  the record. Quote + images produce a `recordWithMedia` embed. */
export const createPost = async (
    text: string,
    facets?: AppBskyRichtextFacet.Main[],
    reply?: { root: { uri: string, cid: string }, parent: { uri: string, cid: string } },
    quote?: { uri: string, cid: string },
    images?: File[],
    media?: { alts?: string[]; video?: { file: File; alt?: string; aspectRatio?: { width: number; height: number } } },
    /** The composer's choices: the post's languages (else Settings → post language) and content-warning self-labels. */
    options?: {
        langs?: string[];
        labels?: string[];
        /** A GIF (or other link) shown as the post's media; its still picture becomes the thumbnail. */
        external?: { uri: string; title?: string; description?: string; thumbUrl?: string };
        /** Who can reply / quote this (first) post. `allow` undefined = anyone, [] = nobody. Else Settings → defaults. */
        interaction?: { allow?: { $type: string; list?: string }[]; quotes: boolean };
    }
) => {
    if (!agent.did) return;
    // Links, @mentions and #tags become real links, as in Bluesky's app.
    if (facets === undefined && text) {
        try {
            const rt = new RichText({ text });
            await rt.detectFacets(agent);
            facets = rt.facets;
        } catch (e) {
            logger.error('Failed to detect links and mentions', e);
        }
    }

    let embed: AppBskyFeedPost.Record['embed'] = undefined;
    let imagesEmbed: AppBskyEmbedRecordWithMedia.Main['media'] | undefined = undefined;

    if (media?.video) {
        // Through Bluesky's video service, like the official app; a failure stops the post.
        const blob = await uploadVideo(media.video.file);
        imagesEmbed = { $type: 'app.bsky.embed.video', video: blob, ...(media.video.alt ? { alt: media.video.alt } : {}), ...(media.video.aspectRatio ? { aspectRatio: media.video.aspectRatio } : {}) };
    } else if (images && images.length > 0) {
        const uploadedImages = [];
        for (const [i, file] of images.entries()) {
            // A picture that can't be uploaded stops the post (never posted without it).
            let uploadRes;
            try {
                const fitted = await fitImage(file, POST_IMAGE_MAX_BYTES);
                uploadRes = await agent.uploadBlob(new Uint8Array(await fitted.arrayBuffer()), { encoding: fitted.type || file.type });
            } catch (e) {
                logger.error("Failed to upload image", e);
                throw new Error('A picture could not be uploaded. Try again.');
            }
            if (!uploadRes.success) throw new Error('A picture could not be uploaded. Try again.');
            uploadedImages.push({
                image: uploadRes.data.blob,
                alt: media?.alts?.[i] ?? '',
                ...(await imageAspectRatio(file)),
            });
        }

        if (uploadedImages.length > 0) {
            imagesEmbed = {
                $type: 'app.bsky.embed.images',
                images: uploadedImages
            };
        }
    }

    if (!imagesEmbed && options?.external) {
        const ext = options.external;
        let thumb: BlobRef | undefined;
        if (ext.thumbUrl) {
            // The thumbnail is a nicety: the GIF is posted without it if it can't be fetched.
            try {
                const res = await fetch(ext.thumbUrl);
                if (res.ok) {
                    const fitted = await fitImage(await res.blob(), LINK_THUMB_MAX_BYTES);
                    const up = await agent.uploadBlob(new Uint8Array(await fitted.arrayBuffer()), { encoding: fitted.type || res.headers.get('content-type') || 'image/gif' });
                    if (up.success) thumb = up.data.blob;
                }
            } catch (e) {
                logger.error('Failed to upload the GIF thumbnail', e);
            }
        }
        imagesEmbed = { $type: 'app.bsky.embed.external', external: { uri: ext.uri, title: ext.title ?? '', description: ext.description ?? '', ...(thumb ? { thumb } : {}) } };
    }

    if (quote) {
        const recordEmbed = {
            $type: 'app.bsky.embed.record' as const,
            record: {
                uri: quote.uri,
                cid: quote.cid
            }
        };

        if (imagesEmbed) {
            embed = {
                $type: 'app.bsky.embed.recordWithMedia',
                media: imagesEmbed,
                record: recordEmbed
            };
        } else {
            embed = recordEmbed;
        }
    } else if (imagesEmbed) {
        embed = imagesEmbed;
    }

    let created: { uri: string; cid: string };
    try {
        const postLanguage = readDeviceSettings().postLanguage;
        const langs = options?.langs?.length ? options.langs : postLanguage ? [postLanguage] : undefined;
        const labels = embed && options?.labels?.length ? options.labels : undefined;
        created = await agent.post({
            text,
            facets,
            reply,
            embed,
            ...(langs ? { langs } : {}),
            ...(labels ? { labels: { $type: 'com.atproto.label.defs#selfLabels', values: labels.map((val) => ({ val })) } } : {}),
        });
    } catch (e) {
        logger.error('Failed to create post', e);
        throw e;
    }
    if (!reply) await applyPostInteractionDefaults(created.uri, options?.interaction);
    // Answering or quoting a post a feed served: tell that feed, as Bluesky's app does.
    if (reply) sendFeedInteraction(reply.parent.uri, 'interactionReply');
    if (quote) sendFeedInteraction(quote.uri, 'interactionQuote');
    return created;
}

/**
 * Settings → Posting: who can reply to / quote new posts. Bluesky stores the
 * choice as a preference; each new post gets a threadgate / postgate record
 * with the same key, like the official app does. The post itself already
 * exists, so a failure here is logged but not thrown.
 */
/** Settings → Posting defaults: who can reply (`undefined` = anyone, [] = nobody, else rules) and quotes. Throws. */
export const getPostInteractionDefaults = async (): Promise<{ allow?: { $type: string; list?: string }[]; quotes: boolean }> => {
    const prefs = await agent.getPreferences();
    const s: { threadgateAllowRules?: { $type: string; list?: string }[]; postgateEmbeddingRules?: { $type?: string }[] } = prefs.postInteractionSettings ?? {};
    return {
        allow: s.threadgateAllowRules,
        quotes: !(s.postgateEmbeddingRules ?? []).some((r) => String(r.$type).endsWith('#disableRule')),
    };
};

/** Makes these the defaults for new posts (Bluesky's own preference). Throws. */
export const savePostInteractionDefaults = async (allow: { $type: string; list?: string }[] | undefined, quotes: boolean) => {
    await agent.setPostInteractionSettings({
        threadgateAllowRules: allow,
        postgateEmbeddingRules: quotes ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' as const }],
    });
};

const applyPostInteractionDefaults = async (postUri: string, chosen?: { allow?: { $type: string; list?: string }[]; quotes: boolean }) => {
    try {
        const settings = chosen
            ? { threadgateAllowRules: chosen.allow, postgateEmbeddingRules: chosen.quotes ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' }] }
            : (await agent.getPreferences()).postInteractionSettings;
        const rkey = postUri.split('/').pop()!;
        const repo = agent.did!;
        const createdAt = new Date().toISOString();
        if (settings?.threadgateAllowRules) {
            await agent.com.atproto.repo.putRecord({
                repo, collection: 'app.bsky.feed.threadgate', rkey,
                record: { $type: 'app.bsky.feed.threadgate', post: postUri, allow: settings.threadgateAllowRules, createdAt },
            });
        }
        if (settings?.postgateEmbeddingRules?.length) {
            await agent.com.atproto.repo.putRecord({
                repo, collection: 'app.bsky.feed.postgate', rkey,
                record: { $type: 'app.bsky.feed.postgate', post: postUri, embeddingRules: settings.postgateEmbeddingRules, createdAt },
            });
        }
    } catch (e) {
        logger.error('Failed to apply reply/quote settings to the new post', e);
    }
};

export const followUser = async (did: string) => {
    if (!agent.did) return;
    profileCache.clear(); // the profiles read ahead say whether I follow them
    try {
        return await agent.follow(did);
    } catch (e) {
        logger.error('Failed to follow user', e);
        throw e;
    }
}

export const unfollowUser = async (followUri: string) => {
    if (!agent.did) return;
    profileCache.clear();
    try {
        return await agent.deleteFollow(followUri);
    } catch (e) {
        logger.error('Failed to unfollow user', e);
        throw e;
    }
}

export const muteUser = async (did: string) => {
    if (!agent.did) return false;
    try {
        await agent.mute(did);
        return true;
    } catch { return false; }
}

/** Blocks an account: an app.bsky.graph.block record (blocks are public). Gives the block's uri (to undo it). */
export const blockUser = async (did: string): Promise<string | false> => {
    if (!agent.did) return false;
    try {
        const { uri } = await agent.app.bsky.graph.block.create({ repo: agent.did }, { subject: did, createdAt: new Date().toISOString() });
        return uri;
    } catch (e) {
        logger.error('Failed to block user', e);
        return false;
    }
}

export const deletePost = async (uri: string): Promise<boolean> => {
    if (!agent.did || !uri) return false;
    try {
        await agent.deletePost(uri);
        return true;
    } catch (e) {
        logger.error("Failed to delete post", e);
        return false;
    }
};

/** A profile link while it is edited: one already saved has its record (`uri`, `cid`) and what it said before. */
export interface EditedLink {
    uri?: string;
    cid?: string;
    url: string;
    title?: string;
    savedUrl?: string;
    savedTitle?: string;
}
/** At most this many links on a profile (Bluesky's `app.bsky.actor.profile` `links`, maxLength 10). */
export const MAX_PROFILE_LINKS = 10;
/** A typed address as Bluesky takes it: https, with `https://` added when it was left out. Null when it isn't one. */
export const linkAddress = (typed: string): string | null => {
    const t = typed.trim();
    if (!t) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t.replace(/^http:/i, 'https:') : `https://${t}`;
    try {
        const u = new URL(withScheme);
        return u.protocol === 'https:' && u.hostname.includes('.') ? u.toString() : null;
    } catch { return null; }
};

/**
 * Saves the name, the description and the profile links (owner 2026-12-20, Bluesky's profile links): each link is an
 * `app.bsky.actor.link` record of its own, and the profile record's `links` lists them in order. New links are
 * created, changed ones rewritten (a new address drops the old site icon), and removed ones deleted after the profile
 * no longer lists them. `avatar` / `banner`: a new photo or cover, or null to remove it (left out: unchanged). The rest
 * of the profile record (pinned post…) is written back as it is.
 * Throws when it couldn't be saved.
 */
export const saveProfile = async (changes: { displayName: string; description: string; links: EditedLink[]; removed: string[]; avatar?: Blob | null; banner?: Blob | null }): Promise<{ uri: string; cid: string }[]> => {
    if (!agent.did) throw new Error('Not signed in');
    const repo = agent.did;
    // A new photo or cover (already cut to its shape, a JPEG of at most 1 MB, Bluesky's limit) is uploaded first; null removes it.
    const upload = async (picture: Blob) => (await agent.uploadBlob(new Uint8Array(await picture.arrayBuffer()), { encoding: picture.type || 'image/jpeg' })).data.blob;
    const avatar = changes.avatar ? await upload(changes.avatar) : undefined;
    const banner = changes.banner ? await upload(changes.banner) : undefined;
    const collection = 'app.bsky.actor.link';
    const rkeyOf = (uri: string) => uri.split('/').pop()!;
    const refs: { uri: string; cid: string }[] = [];
    for (const link of changes.links.slice(0, MAX_PROFILE_LINKS)) {
        const title = link.title?.trim() || undefined;
        if (!link.uri) {
            const res = await agent.com.atproto.repo.createRecord({ repo, collection, record: { $type: collection, url: link.url, ...(title ? { title } : {}), createdAt: new Date().toISOString() } });
            refs.push({ uri: res.data.uri, cid: res.data.cid });
        } else if (link.url !== link.savedUrl || (title ?? '') !== (link.savedTitle ?? '')) {
            const rkey = rkeyOf(link.uri);
            const old = await agent.com.atproto.repo.getRecord({ repo, collection, rkey });
            const record: Record<string, unknown> = { ...old.data.value, $type: collection, url: link.url };
            if (title) record.title = title; else delete record.title;
            if (link.url !== link.savedUrl) delete record.icon;
            const res = await agent.com.atproto.repo.putRecord({ repo, collection, rkey, record, swapRecord: old.data.cid });
            refs.push({ uri: res.data.uri, cid: res.data.cid });
        } else refs.push({ uri: link.uri, cid: link.cid! });
    }
    let record: Record<string, unknown> = { $type: 'app.bsky.actor.profile' };
    let swapRecord: string | undefined;
    try {
        const res = await agent.com.atproto.repo.getRecord({ repo, collection: 'app.bsky.actor.profile', rkey: 'self' });
        record = { ...res.data.value };
        swapRecord = res.data.cid;
    } catch { /* no profile record yet */ }
    record.displayName = changes.displayName;
    if (changes.description) record.description = changes.description; else delete record.description;
    if (refs.length) record.links = refs; else delete record.links;
    if (avatar) record.avatar = avatar; else if (changes.avatar === null) delete record.avatar;
    if (banner) record.banner = banner; else if (changes.banner === null) delete record.banner;
    await agent.com.atproto.repo.putRecord({ repo, collection: 'app.bsky.actor.profile', rkey: 'self', record, swapRecord });
    for (const uri of changes.removed) {
        try { await agent.com.atproto.repo.deleteRecord({ repo, collection, rkey: rkeyOf(uri) }); }
        catch (e) { logger.warn('A removed profile link could not be deleted', e); }
    }
    return refs;
};

/**
 * Pins a post to the top of my profile, or unpins it (null): the profile record's `pinnedPost`.
 * Only that field changes: the record is written back as it is (its avatar/banner are blobs, never
 * the image addresses the profile view shows — writing those would break the photo). Throws on failure.
 */
export const setPinnedPost = async (post: { uri: string; cid: string } | null): Promise<void> => {
    if (!agent.did) throw new Error('Not signed in');
    let record: Record<string, unknown> = { $type: 'app.bsky.actor.profile' };
    let swapRecord: string | undefined;
    try {
        const res = await agent.com.atproto.repo.getRecord({ repo: agent.did, collection: 'app.bsky.actor.profile', rkey: 'self' });
        record = { ...res.data.value };
        swapRecord = res.data.cid;
    } catch { /* no profile record yet */ }
    if (post) record.pinnedPost = { uri: post.uri, cid: post.cid };
    else delete record.pinnedPost;
    await agent.com.atproto.repo.putRecord({ repo: agent.did, collection: 'app.bsky.actor.profile', rkey: 'self', record, swapRecord });
};

/** Controls who can reply to a post via an AT Proto `threadgate` record.
 *  `everybody` deletes the gate record (open replies). Other values create or
 *  overwrite the gate with the corresponding `allowRule`. */
export const updateInteractionSettings = async (postUri: string, type: 'nobody' | 'following' | 'followers' | 'mentions' | 'everybody'): Promise<boolean> => {
    if (!agent.did) return false;
    try {
        const rules: Record<string, { $type: string }[] | undefined> = {
            everybody: undefined,
            nobody: [],
            following: [{ $type: 'app.bsky.feed.threadgate#followingRule' }],
            followers: [{ $type: 'app.bsky.feed.threadgate#followerRule' }],
            mentions: [{ $type: 'app.bsky.feed.threadgate#mentionRule' }],
        };
        await writeThreadgate(postUri, (gate) => ({ ...gate, allow: rules[type] }));
        return true;
    } catch (e) {
        logger.error("Failed to update interaction settings", e);
        return false;
    }
};

/**
 * Changes a post's threadgate record (who can reply + the replies its author hid for everyone; same
 * key as the post). The record is removed when it says nothing any more ("everyone", nothing hidden).
 * Throws on failure.
 */
type GateRules = { allow?: { $type?: string; list?: string }[]; hiddenReplies?: string[] };
const writeThreadgate = async (postUri: string, change: (gate: GateRules) => GateRules) => {
    if (!agent.did) throw new Error('Not signed in');
    const rkey = postUri.split('/').pop()!;
    const repo = agent.did;
    let current: GateRules & { createdAt?: string } = {};
    try {
        const res = await agent.com.atproto.repo.getRecord({ repo, collection: 'app.bsky.feed.threadgate', rkey });
        current = res.data.value;
    } catch { /* none yet */ }
    const next = change({ allow: current.allow, hiddenReplies: current.hiddenReplies });
    const hidden = next.hiddenReplies?.length ? next.hiddenReplies : undefined;
    if (next.allow === undefined && !hidden) {
        try { await agent.com.atproto.repo.deleteRecord({ repo, collection: 'app.bsky.feed.threadgate', rkey }); } catch { /* wasn't there */ }
        return;
    }
    const record: Record<string, unknown> = { $type: 'app.bsky.feed.threadgate', post: postUri, createdAt: current.createdAt || new Date().toISOString() };
    if (next.allow !== undefined) record.allow = next.allow;
    if (hidden) record.hiddenReplies = hidden;
    await agent.com.atproto.repo.putRecord({ repo, collection: 'app.bsky.feed.threadgate', rkey, record });
};

/** Hides a reply on my post for everyone (Bluesky moves it under "hidden replies"), or shows it again. Throws. */
export const setReplyHiddenForEveryone = async (rootUri: string, replyUri: string, hidden: boolean) => {
    await writeThreadgate(rootUri, (gate) => {
        const list = (gate.hiddenReplies || []).filter((u) => u !== replyUri);
        return { ...gate, hiddenReplies: hidden ? [...list, replyUri] : list };
    });
};

/** Mutes / unmutes a conversation (Bluesky's "mute thread": no notifications from it). Throws. */
export const setThreadMuted = async (rootUri: string, muted: boolean) => {
    if (muted) await agent.app.bsky.graph.muteThread({ root: rootUri });
    else await agent.app.bsky.graph.unmuteThread({ root: rootUri });
};

/** Whether my post can be quoted (its postgate record has no "disable" rule). Throws. */
export const getQuotesAllowed = async (postUri: string): Promise<boolean> => {
    if (!agent.did) throw new Error('Not signed in');
    try {
        const res = await agent.com.atproto.repo.getRecord({ repo: agent.did, collection: 'app.bsky.feed.postgate', rkey: postUri.split('/').pop()! });
        return !((res.data.value as AppBskyFeedPostgate.Record).embeddingRules || []).some((r) => r.$type === 'app.bsky.feed.postgate#disableRule');
    } catch (e) {
        const err = e as ErrorLike;
        if (err?.status === 400 || /not found|RecordNotFound/i.test(err?.message || '')) return true;
        throw e;
    }
};

/** Allows or stops quotes of my post: its postgate record (quotes already detached stay detached). Throws. */
export const setQuotesAllowed = async (postUri: string, allowed: boolean) => {
    if (!agent.did) throw new Error('Not signed in');
    const repo = agent.did, rkey = postUri.split('/').pop()!;
    let current: Partial<AppBskyFeedPostgate.Record> = {};
    try { current = (await agent.com.atproto.repo.getRecord({ repo, collection: 'app.bsky.feed.postgate', rkey })).data.value; } catch { /* none yet */ }
    const detached = current.detachedEmbeddingUris?.length ? current.detachedEmbeddingUris : undefined;
    if (allowed && !detached) {
        try { await agent.com.atproto.repo.deleteRecord({ repo, collection: 'app.bsky.feed.postgate', rkey }); } catch { /* wasn't there */ }
        return;
    }
    const record: Record<string, unknown> = { $type: 'app.bsky.feed.postgate', post: postUri, createdAt: current.createdAt || new Date().toISOString(),
        embeddingRules: allowed ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' }] };
    if (detached) record.detachedEmbeddingUris = detached;
    await agent.com.atproto.repo.putRecord({ repo, collection: 'app.bsky.feed.postgate', rkey, record });
};

/** The uri of the post pinned to my profile, if any. Throws. */
export const getMyPinnedPostUri = async (): Promise<string | undefined> => {
    if (!agent.did) throw new Error('Not signed in');
    const res = await agent.getProfile({ actor: agent.did });
    return res.data.pinnedPost?.uri;
};

/** Mutes a thread: no more notifications from it (private, stored by Bluesky). */
export const muteThread = async (rootUri: string) => {
    if (!agent.did) return false;
    try {
        await agent.app.bsky.graph.muteThread({ root: rootUri });
        return true;
    } catch (e) {
        logger.error('Failed to mute thread', e);
        return false;
    }
}

// -- COMMENTS --

export type ReplySort = 'oldest' | 'newest' | 'most-likes' | 'hotness' | 'random';

/** What the code reads from a post's record (Bluesky types it as an open object). */
type PostRecord = { text?: string; createdAt?: string; reply?: { root?: { uri?: string }; parent?: { uri?: string } } };
/** A post as Bluesky sends it, its record read as a post. */
type PostView = Omit<AppBskyFeedDefs.PostView, 'record'> & { record: PostRecord };
/** One node of a getPostThread answer: a post (or a missing / blocked one), with its parent and replies. */
interface ThreadNode { $type?: string; uri?: string; post?: PostView; parent?: ThreadNode; replies?: ThreadNode[] }
type ThreadReply = ThreadNode & { post: PostView };

/**
 * Orders replies like the official app (Settings → Thread Sort Order): the
 * post author's own replies first, then by the chosen order. Applied at every
 * level of the thread.
 */
const sortThreadReplies = (replies: ThreadNode[] | undefined, sort: ReplySort, opDid?: string): ThreadNode[] => {
    const list = (replies || []).filter((r): r is ThreadReply => !!r?.post);
    const time = (r: ThreadReply) => new Date(r.post.indexedAt || r.post.record?.createdAt || 0).getTime();
    const hotness = (r: ThreadReply) => {
        const hours = Math.max(0, (Date.now() - time(r)) / 3_600_000);
        return ((r.post.likeCount || 0) + 1) / Math.pow(hours + 2, 1.8);
    };
    const random = new Map(list.map(r => [r, Math.random()]));
    const compare: Record<ReplySort, (a: ThreadReply, b: ThreadReply) => number> = {
        oldest: (a, b) => time(a) - time(b),
        newest: (a, b) => time(b) - time(a),
        'most-likes': (a, b) => (b.post.likeCount || 0) - (a.post.likeCount || 0) || time(a) - time(b),
        hotness: (a, b) => hotness(b) - hotness(a),
        random: (a, b) => random.get(a)! - random.get(b)!,
    };
    const byOp = (r: ThreadReply) => (opDid && r.post.author?.did === opDid ? 0 : 1);
    return [...list]
        .sort((a, b) => byOp(a) - byOp(b) || (compare[sort] ?? compare.hotness)(a, b))
        .map(r => ({ ...r, replies: sortThreadReplies(r.replies, sort, opDid) }));
};

/** What a thread's first post says about the whole conversation. */
export interface ThreadRootInfo {
    uri: string;
    authorDid: string;
    authorHandle: string;
    /** Replies its author hid for everyone. */
    hiddenReplies: string[];
    /** Who can reply: the threadgate's rules (undefined = everyone). */
    allow?: { $type: string; list?: string }[];
    threadMuted: boolean;
}

const rootInfoOf = (view: PostView & { threadgate?: { record?: { hiddenReplies?: string[]; allow?: { $type: string; list?: string }[] } } }): ThreadRootInfo => ({
    uri: view.uri,
    authorDid: view.author?.did,
    authorHandle: view.author?.handle,
    hiddenReplies: view.threadgate?.record?.hiddenReplies || [],
    allow: view.threadgate?.record?.allow,
    threadMuted: !!view.viewer?.threadMuted,
});

export const getPostComments = async (uri: string, sort?: ReplySort): Promise<{ comments: Comment[], parentChain: Comment[], root?: ThreadRootInfo }> => {
    if (!canRead() || !uri) return { comments: [], parentChain: [] };
    try {
        const res = await agent.getPostThread({ uri, depth: 6, parentHeight: 5 });
        if (res.data.thread) {
            const thread = res.data.thread as ThreadNode;
            const replies = sort ? sortThreadReplies(thread.replies, sort, thread.post?.author?.did) : thread.replies;
            const comments = replies?.map((r) => mapComment(r)) || [];

            // Walk parent chain upward (up to 5 levels)
            const parentChain: Comment[] = [];
            let current = thread.parent;
            let depth = 0;
            let top = thread;
            while (current && current.post && depth < 5) {
                parentChain.unshift(mapComment(current));
                top = current;
                current = current.parent;
                depth++;
            }
            // The conversation's first post: this one, or the top of the chain when it's the root.
            const root = !top.post?.record?.reply ? rootInfoOf(top.post!) : undefined;

            return { comments, parentChain, root };
        }
        return { comments: [], parentChain: [] };
    } catch {
        return { comments: [], parentChain: [] };
    }
}

/** A thread one person wrote as several posts, each answering their own previous one (owner 2026-12-15: shown
 *  as a carousel inside the post). `posts` in order from the first; `index` = where `uri` is in it. Only that
 *  author's chain: the first answer of theirs to each post (oldest first), never other people's replies.
 *  Null when the post is not part of such a thread. Throws on failure. */
export const getSelfThread = async (uri: string): Promise<{ posts: Post[]; index: number } | null> => {
    if (!canRead() || !uri) throw new Error('getSelfThread: no session yet');
    const { data } = await agent.getPostThread({ uri, depth: 30, parentHeight: 30 });
    const node = data.thread as ThreadNode;
    if (!node?.post || node.post.uri !== uri) return null;
    const did = node.post.author?.did;
    const answers = (child: ThreadNode, parent: ThreadNode): child is ThreadReply => child?.post?.author?.did === did && child.post.record?.reply?.parent?.uri === parent.post!.uri;
    const before: PostView[] = [];
    let up = node;
    while (up.parent?.post && answers(up, up.parent)) { before.unshift(up.parent.post); up = up.parent; }
    const after: PostView[] = [];
    let down = node;
    for (let i = 0; i < 50; i++) {
        const next = (down.replies ?? [])
            .filter((r) => answers(r, down))
            .sort((a, b) => Date.parse(a.post.record?.createdAt ?? a.post.indexedAt) - Date.parse(b.post.record?.createdAt ?? b.post.indexedAt))[0];
        if (!next) break;
        after.push(next.post);
        down = next;
    }
    const chain = [...before, node.post, ...after];
    if (chain.length < 2) return null;
    return { posts: chain.map(mapPostToLocal), index: before.length };
};

/** Where a reply sits: the thread's root post and the replies from the first
 *  level down to it (uris, the reply itself last). Null if it can't be read. */
export const getReplyContext = async (uri: string): Promise<{ root: Post; path: string[] } | null> => {
    if (!canRead() || !uri) return null;
    const res = await agent.getPostThread({ uri, depth: 0, parentHeight: 1000 });
    let node = res.data.thread as ThreadNode;
    if (!node?.post) return null;
    const path: string[] = [];
    while (node.parent?.post) { path.unshift(node.post!.uri); node = node.parent; }
    const rootUri = node.post!.record?.reply?.root?.uri;
    if (rootUri && rootUri !== node.post!.uri) {
        // The chain is broken (a deleted or blocked post): open the root anyway.
        path.unshift(node.post!.uri);
        const root = await getPostByUri(rootUri);
        return root ? { root, path } : null;
    }
    return { root: mapPostToLocal(node.post!), path };
}

/** One reply's own replies, read again from Bluesky (the first load stops 6 levels down), in the
 *  chosen order. `opDid`: the thread's first post's author, whose replies come first. Throws. */
export const getReplyReplies = async (uri: string, sort?: ReplySort, opDid?: string): Promise<Comment[]> => {
    const res = await agent.getPostThread({ uri, depth: 6, parentHeight: 0 });
    const thread = res.data.thread as ThreadNode;
    if (!thread?.post) return [];
    const replies = sort ? sortThreadReplies(thread.replies, sort, opDid) : thread.replies;
    return (replies || []).filter((r) => r?.post?.record && r?.post?.author).map((r) => mapComment(r));
};

/** Whether a reply has replies that weren't loaded with it (it sat at the bottom of the first load). */
export const hasUnloadedReplies = (c: Comment) => !c.replies?.length && ((c.raw as { replyCount?: number } | undefined)?.replyCount ?? 0) > 0;

/** A post's replies (like getPostComments) plus the levels to open to show the
 *  reply `path` ends with: the replies above it, each with its own replies.
 *  `openLast`: also open the last one's own level (its replies). */
export const getPostCommentsAt = async (uri: string, path: string[], sort?: ReplySort, openLast = false): Promise<{ comments: Comment[], parentChain: Comment[], stack: Comment[], root?: ThreadRootInfo }> => {
    const res = await getPostComments(uri, sort);
    const stack: Comment[] = [];
    // Bluesky doesn't always send every reply (long threads, a missing parent): a reply on the path
    // that isn't in its level is read by itself and put first, so it can always be shown and marked.
    const ensure = async (list: Comment[], target: string) => {
        const found = list.find((c) => c.uri === target);
        if (found) return found;
        try {
            const thread = (await agent.getPostThread({ uri: target, depth: 6, parentHeight: 1 })).data.thread as ThreadNode;
            if (!thread?.post?.record || !thread?.post?.author) return undefined;
            const replies = sort ? sortThreadReplies(thread.replies, sort, res.root?.authorDid) : thread.replies;
            const node: Comment = { ...mapComment({ ...thread, parent: undefined, replies }), parentGone: goneOf(thread.parent) };
            list.unshift(node);
            return node;
        } catch { return undefined; }
    };
    let level = res.comments;
    const levels = openLast ? path.length : path.length - 1;
    for (let i = 0; i < path.length; i++) {
        const node = await ensure(level, path[i]);
        if (!node || i >= levels) break;
        const next = path[i + 1];
        if (next ? !node.replies?.some((r) => r.uri === next) : hasUnloadedReplies(node)) {
            // Deeper than the first load: read this reply's own thread.
            try { node.replies = await getReplyReplies(node.uri!, sort, res.root?.authorDid); } catch { break; }
        }
        node.replies = node.replies ?? [];
        stack.push(node);
        level = node.replies;
    }
    return { ...res, stack };
}

// -- FEEDS & LISTS --

/** Bluesky gives its popular feeds page by page in an order of its own: the second page has feeds with more likes than most of
 *  the first (seen 2026-12-31). So the first load brings two long pages (all of Bluesky's popular ones, the best of a search), for
 *  the list to be in order of likes from the start. */
const popularFeedPages = async (cursor?: string, query?: string): Promise<{ feeds: FeedCard[]; cursor?: string }> => {
    const page = (from?: string) => agent.app.bsky.unspecced.getPopularFeedGenerators({ limit: 100, cursor: from, query }).then((res) => res.data);
    const first = await page(cursor);
    const second = !cursor && first.cursor ? await page(first.cursor).catch(() => null) : null;
    const views = new Map([...first.feeds, ...(second?.feeds ?? [])].map((f) => [f.uri, f]));
    return { feeds: [...views.values()].map(mapFeedGenerator), cursor: second ? second.cursor : first.cursor };
};

export const getPopularFeeds = async (cursor?: string): Promise<{ feeds: FeedCard[], cursor?: string }> => {
    if (!canRead()) return { feeds: [], cursor: undefined };
    try {
        return await popularFeedPages(cursor);
    } catch {
        return { feeds: [], cursor: undefined };
    }
};

/** One feed's details (name, avatar, description, creator...), in the shape of `getPopularFeeds`. Throws on failure. */
export const getFeedInfo = async (uri: string) => {
    const { data: { view } } = await agent.app.bsky.feed.getFeedGenerator({ feed: uri });
    return mapFeedGenerator(view);
};

/** Everything the feed details drawer shows: the feed, whether its service answers, its
 *  record (SkyFeed keeps its rules there, `skyfeedBuilder`; Graze its order) and the names /
 *  pictures of what the rules point to (lists, accounts, posts, feeds). Throws if the feed itself
 *  can't be read; the rest is optional (null / left out when it can't be read). */
export const getFeedDetails = async (uri: string) => {
    const [, , repo, , rkey] = uri.split('/');
    // Both at once (one wait instead of two); the rules stay unknown if the record can't be read.
    const [{ data }, record] = await Promise.all([
        agent.app.bsky.feed.getFeedGenerator({ feed: uri }),
        agent.com.atproto.repo.getRecord({ repo, collection: 'app.bsky.feed.generator', rkey }).then(r => r.data.value, () => null),
    ]);
    const look = emptyLookup();
    const refs = feedRuleRefs(record);
    await Promise.all([
        refs.feeds.length ? agent.app.bsky.feed.getFeedGenerators({ feeds: refs.feeds.slice(0, 50) })
            .then(r => r.data.feeds.forEach((f) => { look.feeds[f.uri] = f.displayName; })).catch(() => {}) : null,
        refs.dids.length ? agent.getProfiles({ actors: refs.dids.slice(0, 25) })
            .then(r => r.data.profiles.forEach((p) => { look.people[p.did] = { handle: p.handle, name: p.displayName, avatar: p.avatar }; })).catch(() => {}) : null,
        refs.posts.length ? agent.getPosts({ uris: refs.posts.slice(0, 25) })
            .then(r => r.data.posts.forEach((p) => { look.posts[p.uri] = String((p.record as PostRecord)?.text || '').split('\n')[0]; })).catch(() => {}) : null,
        // A short list is read whole: its count is the accounts it really shows (Bluesky's count also
        // has deleted, deactivated and blocked ones — "5 accounts" for a list showing 1).
        ...refs.lists.slice(0, 12).map(l => agent.app.bsky.graph.getList({ list: l, limit: 100 })
            .then(r => { look.lists[l] = { name: r.data.list.name, count: r.data.cursor ? r.data.list.listItemCount : r.data.items.length, avatar: r.data.list.avatar }; }).catch(() => {})),
    ]);
    return { feed: mapFeedGenerator(data.view), isOnline: data.isOnline, isValid: data.isValid, record, look };
};

/** One page of a list's accounts (the feed details drawer's list view). Throws on failure. */
export const getListPage = async (uri: string, cursor?: string) => {
    const { data } = await agent.app.bsky.graph.getList({ list: uri, limit: 50, cursor });
    const l = data.list;
    return {
        list: { name: l.name, description: l.description || '', count: (!cursor && !data.cursor ? data.items.length : l.listItemCount), avatar: l.avatar, creatorHandle: l.creator?.handle, purpose: l.purpose },
        members: mapPeople(data.items.map((i) => i.subject)),
        cursor: data.cursor,
    };
};

/** Likes a feed; returns the like's URI (to take it back). Throws on failure. */
export const likeFeed = async (uri: string, cid: string) => (await agent.like(uri, cid)).uri;
/** Takes back a like (its URI). Throws on failure. */
export const unlikeFeed = async (likeUri: string) => { await agent.deleteLike(likeUri); };

/** A feed as the app shows it (Explore, Feeds, search, the feed details drawer). */
export type FeedCard = ReturnType<typeof mapFeedGenerator> & { icon?: string; type?: string };
const mapFeedGenerator = (f: AppBskyFeedDefs.GeneratorView) => ({
    id: f.uri,
    name: f.displayName,
    description: f.description,
    subscribers: f.likeCount ? `${f.likeCount}` : '0',
    likeCount: f.likeCount ?? 0,
    creatorHandle: f.creator?.handle,
    creatorDid: f.creator?.did,
    creatorName: f.creator?.displayName,
    creatorTick: tickOf(f.creator),
    creatorIsBot: isAutomated(f.creator?.did, f.creator),
    creatorAvatar: f.creator?.avatar,
    uri: f.uri,
    cid: f.cid,
    /** The service that runs it (e.g. did:web:skyfeed.me). */
    serviceDid: f.did,
    acceptsInteractions: !!f.acceptsInteractions,
    contentMode: f.contentMode,
    labels: (f.labels ?? []).map((l) => l.val),
    avatar: f.avatar,
    icon: 'Globe',
    type: 'Community',
    created: f.indexedAt,
    viewerState: f.viewer,
});

/** A topic's feeds for the Feeds tab: its hand-picked feeds (`uris`, in that order)
 *  and the popular feeds found by its name. Throws on failure. */
export const getTopicFeeds = async (uris: string[], term: string, cursor?: string): Promise<{ featured: FeedCard[]; popular: FeedCard[]; cursor?: string }> => {
    const [picked, found] = await Promise.all([
        cursor || !uris.length ? Promise.resolve(null) : agent.app.bsky.feed.getFeedGenerators({ feeds: uris }),
        popularFeedPages(cursor, term),
    ]);
    const featured = picked
        ? uris.map(u => picked.data.feeds.find((f) => f.uri === u)).filter((f): f is AppBskyFeedDefs.GeneratorView => Boolean(f)).map(mapFeedGenerator)
        : [];
    return { featured, popular: found.feeds, cursor: found.cursor };
};

export const searchFeeds = async (term: string, limit: number = 20, cursor?: string): Promise<{ items: FeedCard[], cursor?: string }> => {
    if (!canRead()) return { items: [] };
    try {
        const res = await agent.app.bsky.unspecced.getPopularFeedGenerators({ limit, cursor, query: term });
        const items = res.data.feeds.map((f) => ({ ...mapFeedGenerator(f), icon: 'Hash', type: 'Search Result' }));
        return { items, cursor: res.data.cursor };
    } catch { return { items: [] }; }
}

/** The most liked feeds found for `term`. Bluesky's search has no such order: the best matches it gives (up to 300) are
 *  put in order here. Throws. */
export const searchTopFeeds = async (term: string): Promise<FeedCard[]> => {
    const found = new Map<string, FeedCard>();
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
        const res = await agent.app.bsky.unspecced.getPopularFeedGenerators({ limit: 100, cursor, query: term });
        res.data.feeds.forEach((f) => found.set(f.uri, { ...mapFeedGenerator(f), icon: 'Hash', type: 'Search Result' }));
        cursor = res.data.cursor;
        if (!cursor || !res.data.feeds.length) break;
    }
    return [...found.values()].sort((a, b) => b.likeCount - a.likeCount);
};

/** Fetches the user's saved/pinned feed list. Requires two round-trips:
 *  (1) actor preferences to get saved feed URIs, (2) feed generator details
 *  to get display names and avatars. Returns [] if no feeds are saved.
 *  Throws when it can't load them (no session yet, network or server error):
 *  returning [] there was stored as "the user has no feeds", and they only
 *  came back after a few reloads. */
export const getSavedFeeds = async () => {
    if (isSignedOut()) return getSignedOutFeeds();
    if (!agent.did) throw new Error('getSavedFeeds: no session yet');
    const prefs = await agent.app.bsky.actor.getPreferences();
    const savedFeedsPref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;

    if (!savedFeedsPref) return [];

    const items = savedFeedsPref.items;
    const feedUris = items.filter((i) => i.type === 'feed').map((i) => i.value);

    if (feedUris.length === 0) return [];

    return feedsInOrder(feedUris, (uri) => items.find((i) => i.value === uri)?.pinned);
}

/** The feeds of the pill without an account, in the owner's order (2027-01-02); the first one is always at its left. */
const SIGNED_OUT_FEEDS = [
    'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot', // Discover
    'at://did:plc:tenurhgjptubkk5zf5qhi3og/app.bsky.feed.generator/catch-up',
    'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/hot-classic',
    'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/bsky-team',
];
const getSignedOutFeeds = () => feedsInOrder(SIGNED_OUT_FEEDS, () => true);

/** These feeds with their details, in this order (not the server's). */
const feedsInOrder = async (feedUris: string[], isPinned: (uri: string) => boolean | undefined) => {
    const gens = await agent.app.bsky.feed.getFeedGenerators({ feeds: feedUris });
    const at = (uri: string) => feedUris.indexOf(uri);
    return [...gens.data.feeds].sort((a, b) => at(a.uri) - at(b.uri)).map((f) => ({
        id: f.uri,
        uri: f.uri,
        name: f.displayName,
        description: f.description,
        avatar: f.avatar,
        // The creator comes whole with the list: kept, so the feed's details drawer shows them at once.
        creatorHandle: f.creator.handle,
        creatorDid: f.creator.did,
        creatorName: f.creator.displayName,
        creatorTick: tickOf(f.creator),
        creatorIsBot: isAutomated(f.creator?.did, f.creator),
        creatorAvatar: f.creator.avatar,
        viewerState: {
            ...f.viewer,
            isPinned: isPinned(f.uri),
            isSaved: true
        },
        likeCount: f.likeCount
    }));
};

export const toggleSaveFeed = async (feedUri: string) => {
    if (!agent.did) return false;
    try {
        const prefs = await agent.app.bsky.actor.getPreferences();
        const currentPrefs = prefs.data.preferences.filter((p) => p.$type !== 'app.bsky.actor.defs#savedFeedsPrefV2');
        let savedFeedsPref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;

        let items = savedFeedsPref ? [...savedFeedsPref.items] : [];
        const exists = items.find((i) => i.value === feedUri);

        if (exists) {
            items = items.filter((i) => i.value !== feedUri);
        } else {
            items.push({ type: 'feed', value: feedUri, pinned: false, id: Math.random().toString(36).substring(7) });
        }

        await agent.app.bsky.actor.putPreferences({
            preferences: [
                ...currentPrefs,
                { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items }
            ]
        });
        return true;
    } catch {
        return false;
    }
}

/** Pins a feed to Home (the feed pill), saving it first if needed, or unpins it.
 *  Stored on Bluesky (`savedFeedsPrefV2`, shared with the official app). Throws on failure. */
export const togglePinFeed = async (feedUri: string) => {
    const prefs = await agent.app.bsky.actor.getPreferences();
    const others = prefs.data.preferences.filter((p) => p.$type !== 'app.bsky.actor.defs#savedFeedsPrefV2');
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    const items = pref ? [...pref.items] : [];
    const i = items.findIndex((it) => it.value === feedUri);
    if (i >= 0) items[i] = { ...items[i], pinned: !items[i].pinned };
    else items.push({ type: 'feed', value: feedUri, pinned: true, id: Math.random().toString(36).substring(7) });
    await agent.app.bsky.actor.putPreferences({ preferences: [...others, { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items }] });
};

/** Stores what Manage feeds shows: which feeds stay saved, which are pinned, and their order
 *  (`savedFeedsPrefV2`, shared with the official app). Lists and Following keep their places.
 *  `feeds` = the drawer's feeds (custom feeds only, in order); `shown` = the feeds it opened with
 *  (a saved feed it never showed, e.g. one that failed to load, is left as it is). Throws on failure. */
export const saveFeedLayout = async (feeds: { uri: string; pinned: boolean }[], shown: string[]) => {
    const prefs = await agent.app.bsky.actor.getPreferences();
    const others = prefs.data.preferences.filter((p) => p.$type !== 'app.bsky.actor.defs#savedFeedsPrefV2');
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    const old: AppBskyActorDefs.SavedFeed[] = pref ? pref.items : [];
    const next = feeds.map((f) => {
        const item = old.find((i) => i.type === 'feed' && i.value === f.uri);
        return item ? { ...item, pinned: f.pinned } : { type: 'feed', value: f.uri, pinned: f.pinned, id: Math.random().toString(36).substring(7) };
    });
    // Each feed slot takes the next feed in the new order; removed feeds leave no slot.
    const items: AppBskyActorDefs.SavedFeed[] = [];
    let n = 0;
    for (const item of old) {
        if (item.type !== 'feed' || !shown.includes(item.value)) items.push(item);
        else if (n < next.length) items.push(next[n++]);
    }
    items.push(...next.slice(n));
    await agent.app.bsky.actor.putPreferences({ preferences: [...others, { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items }] });
};

// -- SEARCH --

export const searchUsers = async (term: string, limit: number = 20, cursor?: string): Promise<{ items: User[], cursor?: string }> => {
    if (!canRead()) return { items: [] };
    try {
        const res = await agent.searchActors({ term, limit, cursor });
        return { items: mapPeople(res.data.actors), cursor: res.data.cursor };
    } catch { return { items: [] }; }
}

export const searchPosts = async (term: string, limit: number = 20, cursor?: string, sort?: 'top' | 'latest'): Promise<{ items: Post[], cursor?: string }> => {
    if (!agent.did) return { items: [] };
    try {
        const res = await agent.app.bsky.feed.searchPosts({ q: term, limit, cursor, sort });
        return { items: res.data.posts.map(mapPostToLocal), cursor: res.data.cursor };
    } catch { return { items: [] }; }
}

/** People whose name or handle starts like `term`, while typing in the search (Bluesky's typeahead). */
export const searchUsersTypeahead = async (term: string, limit: number = 5): Promise<User[]> => {
    if (!canRead() || !term.trim()) return [];
    try {
        const res = await agent.searchActorsTypeahead({ q: term, limit });
        return mapPeople(res.data.actors);
    } catch { return []; }
};

/** The full profiles (posts / followers / following counts) of these people, 25 per request.
 *  Search gives people without their numbers. Throws. */
export const getProfilesOf = async (dids: string[]): Promise<User[]> => {
    const out: User[] = [];
    for (let i = 0; i < dids.length; i += 25) {
        const res = await agent.getProfiles({ actors: dids.slice(i, i + 25) });
        out.push(...res.data.profiles.map(mapProfileToUser));
    }
    return out;
};

/** The most followed people found for `term`. Bluesky's search has no such order and gives no counts: the best matches
 *  (up to 200) are read with their numbers and put in order here. Throws. */
export const searchTopUsers = async (term: string): Promise<User[]> => {
    const dids = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < 2; page++) {
        const res = await agent.searchActors({ term, limit: 100, cursor });
        res.data.actors.forEach((a) => dids.add(a.did));
        cursor = res.data.cursor;
        if (!cursor || !res.data.actors.length) break;
    }
    const all = [...dids];
    const pages = Array.from({ length: Math.ceil(all.length / 25) }, (_, i) => getProfilesOf(all.slice(i * 25, i * 25 + 25)));
    return (await Promise.all(pages)).flat().sort((a, b) => b.followers - a.followers);
};

// -- NOTIFICATIONS --

const NOTIFICATION_TYPE: Record<string, Notification['type']> = {
    like: 'LIKE', 'like-via-repost': 'LIKE', repost: 'REPOST', 'repost-via-repost': 'REPOST', reply: 'COMMENT',
    quote: 'QUOTE', mention: 'MENTION', follow: 'FOLLOW', 'starterpack-joined': 'STARTERPACK', 'subscribed-post': 'POST',
    verified: 'VERIFIED', unverified: 'VERIFIED',
};
/** What the code reads from a notification's record (Bluesky types it as an open object). */
type NotificationRecord = PostRecord & { subject?: { uri?: string }; embed?: { record?: { uri?: string; record?: { uri?: string } } } };
export type RawNotification = Omit<AppBskyNotificationListNotifications.Notification, 'record'> & { record: NotificationRecord };
/** A thread node that is gone: 'deleted' (not found) or 'blocked'. */
const goneOf = (n: (ThreadNode & { notFound?: boolean; blocked?: boolean }) | undefined): 'deleted' | 'blocked' | undefined =>
    n?.notFound || String(n?.$type).endsWith('#notFoundPost') ? 'deleted' : n?.blocked || String(n?.$type).endsWith('#blockedPost') ? 'blocked' : undefined;
const POST_REASONS = new Set(['like', 'like-via-repost', 'repost', 'repost-via-repost', 'reply', 'quote']);
const isPostUri = (uri?: string) => !!uri && uri.includes('/app.bsky.feed.post/');
/** The post a notification is about: for a like / repost the post itself (also through my repost),
 *  for a reply the post replied to, for a quote the quoted one; a mention or a new post is its own. */
const notificationPostUri = (n: RawNotification): string | undefined => {
    switch (n.reason) {
        case 'like': case 'repost': case 'like-via-repost': case 'repost-via-repost': return n.record?.subject?.uri || n.reasonSubject;
        case 'reply': return n.record?.reply?.parent?.uri || n.reasonSubject;
        case 'quote': { const e = n.record?.embed; return e?.record?.record?.uri || e?.record?.uri || n.reasonSubject; }
        case 'mention': case 'subscribed-post': return n.uri;
        default: return undefined;
    }
};

export const getNotifications = async (cursor?: string) => {
    if (!agent.did) return { notifications: [] as Notification[], cursor: undefined as string | undefined };
    const res = await agent.listNotifications({ limit: 50, cursor });
    const raw = res.data.notifications as RawNotification[];
    // The posts shown next to them (picture or text, counts): read in groups of 25. Optional: without
    // them the panel still works (no picture), so a failed read is not an error here.
    const uris = [...new Set(raw.flatMap((n) => [notificationPostUri(n), ['reply', 'quote', 'mention', 'subscribed-post'].includes(n.reason) ? n.uri : undefined]).filter(isPostUri) as string[])];
    const posts = new Map<string, NotificationPost>();
    const me = agent.did;
    const readPosts = async (list: string[]) => {
        const views: PostView[] = [];
        const chunks = Array.from({ length: Math.ceil(list.length / 25) }, (_, i) => list.slice(i * 25, i * 25 + 25));
        const batches = await Promise.allSettled(chunks.map((uris) => agent.getPosts({ uris })));
        const retry: string[] = [];
        batches.forEach((batch, i) => { if (batch.status === 'fulfilled') views.push(...(batch.value.data.posts as PostView[])); else retry.push(...chunks[i]); });
        // One bad post makes its whole group fail: read that group's posts one by one.
        const single = await Promise.allSettled(retry.map((u) => agent.getPosts({ uris: [u] })));
        for (const r of single) if (r.status === 'fulfilled') views.push(...(r.value.data.posts as PostView[]));
        return views;
    };
    const pictureOf = (pv: PostView): string | undefined => {
        try { const local = mapPostToLocal(pv); return local.thumbUrl || local.imageUrl || undefined; } catch { return undefined; }
    };
    const views = await readPosts(uris);
    const viewByUri = new Map(views.map((pv) => [pv.uri, pv]));
    // A post getPosts didn't give back (owner 2026-12-12: rows said "Post unavailable" for posts that
    // open fine): read it the way opening it does, through the thread — for a reply, its parent as
    // Bluesky has it. `postUriOf` keeps the uri that was found, so grouping and opening use it.
    const postUriOf = new Map<string, string>();
    const goneOfNotif = new Map<string, 'deleted' | 'blocked'>();
    const unresolved = raw.filter((n) => POST_REASONS.has(n.reason) && !viewByUri.has(notificationPostUri(n) ?? ''));
    await Promise.allSettled(unresolved.map(async (n) => {
        const wanted = notificationPostUri(n);
        if (n.reason === 'reply') {
            const thread = (await agent.getPostThread({ uri: n.uri, depth: 0, parentHeight: 1 })).data.thread as ThreadNode;
            const parent = thread?.parent?.post;
            if (parent) { viewByUri.set(parent.uri, parent); postUriOf.set(n.uri, parent.uri); }
            const gone = goneOf(thread?.parent);
            if (gone) goneOfNotif.set(n.uri, gone);
        } else if (wanted && isPostUri(wanted)) {
            const thread = (await agent.getPostThread({ uri: wanted, depth: 0, parentHeight: 0 })).data.thread as ThreadNode;
            if (thread?.post) { viewByUri.set(thread.post.uri, thread.post); postUriOf.set(n.uri, thread.post.uri); }
            const gone = goneOf(thread);
            if (gone) goneOfNotif.set(n.uri, gone);
        }
    }));
    if (unresolved.length) console.warn('Notifications: posts read through their thread', unresolved.map((n) => [n.reason, notificationPostUri(n), postUriOf.get(n.uri) ?? 'not found']));
    // A reply without a picture of its own shows the picture of the post that started its thread
    // (however deep the reply is), so you can tell where it comes from (owner 2026-12-12).
    const rootOf = (pv: PostView): string | undefined => pv.record?.reply?.root?.uri;
    // A reply to a gone post still names the post that started its thread: read it, so the row can
    // show where it comes from (owner 2026-12-12: "my deleted reply was on The Verge's post").
    const goneRootOf = (n: RawNotification): string | undefined => {
        const root = n.reason === 'reply' && goneOfNotif.has(n.uri) ? n.record?.reply?.root?.uri : undefined;
        return root && root !== notificationPostUri(n) ? root : undefined;
    };
    const goneRoots = [...new Set(raw.map(goneRootOf).filter((u) => isPostUri(u) && !viewByUri.has(u!)) as string[])];
    for (const pv of await readPosts(goneRoots)) viewByUri.set(pv.uri, pv);
    const all = [...viewByUri.values()];
    const missingRoots = [...new Set(all.filter((pv) => !pictureOf(pv)).map(rootOf).filter((u) => isPostUri(u) && !viewByUri.has(u!)) as string[])];
    for (const pv of await readPosts(missingRoots)) viewByUri.set(pv.uri, pv);
    for (const pv of all) {
        const root = rootOf(pv) ? viewByUri.get(rootOf(pv)!) : undefined;
        posts.set(pv.uri, {
            uri: pv.uri, text: pv.record?.text || '', thumb: pictureOf(pv) || (root && pictureOf(root)), isMine: pv.author?.did === me, isReply: !!pv.record?.reply,
            authorName: pv.author?.displayName || pv.author?.handle || '', replyCount: pv.replyCount || 0, likeCount: pv.likeCount || 0,
        });
    }
    const notifications: Notification[] = raw.map((n) => {
        const type = NOTIFICATION_TYPE[n.reason] || 'OTHER';
        const postUri = postUriOf.get(n.uri) ?? notificationPostUri(n);
        return {
            id: n.uri,
            type,
            user: mapProfileToUser(n.author),
            text: n.record?.text,
            isRead: n.isRead,
            createdAt: formatRelativeTime(n.indexedAt),
            indexedAt: n.indexedAt,
            postImage: undefined,
            subjectUri: type === 'LIKE' || type === 'REPOST' ? postUri : n.reasonSubject || (type === 'COMMENT' || type === 'QUOTE' ? n.uri : undefined),
            via: n.reason?.endsWith('-via-repost'),
            postUri,
            post: postUri ? posts.get(postUri) : undefined,
            own: posts.get(n.uri),
            postGone: goneOfNotif.get(n.uri),
            goneRoot: goneRootOf(n) ? posts.get(goneRootOf(n)!) : undefined,
            goneMine: goneOfNotif.has(n.uri) ? (notificationPostUri(n) ?? '').split('/')[2] === me : undefined,
            raw: n,
        };
    });
    return { notifications, cursor: res.data.cursor };
}

/** How many notifications I haven't seen yet: the bell's red dot. */
export const countUnreadNotifications = async (): Promise<number> => {
    if (!agent.did) return 0;
    const res = await agent.countUnreadNotifications();
    return res.data.count || 0;
};

export const markNotificationsSeen = async () => {
    if (!agent.did) return;
    clearPhoneAlerts('notification:');
    try {
        await agent.updateSeenNotifications(new Date().toISOString());
    } catch { }
}

// -- SETTINGS & PREFERENCES: see services/preferences.ts --

// -- LISTS & GRAPHS --

export const getActorFeeds = async (actor: string) => {
    if (!canRead() || !actor) return [];
    try {
        const res = await agent.app.bsky.feed.getActorFeeds({ actor });
        return res.data.feeds.map((f) => ({
            id: f.uri,
            uri: f.uri,
            name: f.displayName,
            avatar: f.avatar,
            description: f.description,
            creatorHandle: f.creator?.handle,
            creatorDid: f.creator?.did,
            creatorName: f.creator?.displayName,
            creatorTick: tickOf(f.creator),
            creatorIsBot: isAutomated(f.creator?.did, f.creator),
            creatorAvatar: f.creator?.avatar,
            likeCount: f.likeCount,
        }));
    } catch { return []; }
}

/** A profile's Lists tab: curated and moderation lists only, like Bluesky (a starter pack's own
 *  list shows under Starter packs). Throws on failure, so the tab can offer "Try again". */
export const getActorLists = async (actor: string) => {
    if (!canRead() || !actor) throw new Error('getActorLists: no session yet');
    const res = await agent.app.bsky.graph.getLists({ actor, limit: 100, purposes: ['modlist', 'curatelist'] });
    return res.data.lists.map((l) => ({
        ...mapLibraryList(l),
        id: l.uri,
        description: l.description,
    }));
}

/** A starter pack as a profile's Starter packs tab shows it (Bluesky's `starterPackViewBasic`). */
export interface StarterPackInfo {
    uri: string;
    name: string;
    description?: string;
    /** The list of accounts in it (opens like a list). */
    listUri?: string;
    creatorHandle: string;
    /** People in it, and people who joined Bluesky with it (this week / ever) — Bluesky's own counts. */
    count: number;
    joinedWeek: number;
    joinedAllTime: number;
}

/** The people in a list I don't follow yet (a starter pack's "Follow all" asks first with how many). Throws on failure. */
export const getListPeopleToFollow = async (listUri: string): Promise<{ dids: string[]; faces: string[] }> => {
    if (!agent.did) throw new Error('getListPeopleToFollow: no session yet');
    const todo: string[] = [];
    const faces: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
        const { data } = await agent.app.bsky.graph.getList({ list: listUri, limit: 100, cursor });
        for (const item of data.items) {
            const s = item.subject;
            if (s?.did && s.did !== agent.did && !s.viewer?.following && !s.viewer?.blocking && !todo.includes(s.did)) {
                todo.push(s.did);
                if (s.avatar && faces.length < 4) faces.push(s.avatar);
            }
        }
        cursor = data.cursor;
        if (!cursor) break;
    }
    return { dids: todo, faces };
};

/** Follows these accounts (a starter pack's "Follow all", once confirmed). Throws on failure. */
export const followAccounts = async (dids: string[]): Promise<void> => {
    if (!agent.did) throw new Error('followAccounts: no session yet');
    for (let i = 0; i < dids.length; i += 8) await Promise.all(dids.slice(i, i + 8).map((did) => agent.follow(did)));
};

/** A profile's Starter packs tab (`app.bsky.graph.getActorStarterPacks`). Throws on failure. */
export const getActorStarterPacks = async (actor: string): Promise<StarterPackInfo[]> => {
    if (!canRead() || !actor) throw new Error('getActorStarterPacks: no session yet');
    const out: StarterPackInfo[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
        const res = await agent.app.bsky.graph.getActorStarterPacks({ actor, limit: 100, cursor });
        for (const sp of res.data.starterPacks as (AppBskyGraphDefs.StarterPackViewBasic & { listItemCount?: number })[]) {
            const record = (sp.record ?? {}) as { name?: string; description?: string; list?: string };
            out.push({
                uri: sp.uri,
                name: record.name || 'Starter pack',
                description: record.description || undefined,
                listUri: record.list,
                creatorHandle: sp.creator?.handle ?? '',
                count: sp.listItemCount ?? 0,
                joinedWeek: sp.joinedWeekCount ?? 0,
                joinedAllTime: sp.joinedAllTimeCount ?? 0,
            });
        }
        cursor = res.data.cursor;
        if (!cursor) break;
    }
    return out;
}

/** A list as the Library shows it. */
export interface LibraryList {
    uri: string;
    /** Same as `uri` where a list is opened from a profile's tabs. */
    id?: string;
    description?: string;
    name: string;
    purpose: 'curate' | 'mod' | 'reference';
    avatar?: string;
    /** Accounts in it (Bluesky's own count). */
    count: number;
    creatorHandle: string;
    /** Pinned on Home (saved lists only). */
    pinned?: boolean;
}
const mapLibraryList = (l: AppBskyGraphDefs.ListView, pinned?: boolean): LibraryList => ({
    uri: l.uri, name: l.name, avatar: l.avatar, count: l.listItemCount ?? 0, creatorHandle: l.creator?.handle ?? '',
    purpose: String(l.purpose).endsWith('modlist') ? 'mod' : String(l.purpose).endsWith('referencelist') ? 'reference' : 'curate',
    pinned,
});

/** My own lists (curated and moderation). Throws on failure. */
export const getMyLists = async (): Promise<LibraryList[]> => {
    if (!agent.did) throw new Error('getMyLists: no session yet');
    const out: LibraryList[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
        const res = await agent.app.bsky.graph.getLists({ actor: agent.did, limit: 100, cursor });
        out.push(...res.data.lists.map((l) => mapLibraryList(l)));
        cursor = res.data.cursor;
        if (!cursor) break;
    }
    return out;
};

/** Other people's lists I saved (or pinned) — stored with the saved feeds in my Bluesky preferences.
 *  A list that can't be read any more is skipped. Throws when the preferences can't be read. */
export const getSavedLists = async (): Promise<LibraryList[]> => {
    if (!agent.did) throw new Error('getSavedLists: no session yet');
    const prefs = await agent.app.bsky.actor.getPreferences();
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    const items = (pref?.items ?? []).filter((i) => i.type === 'list');
    const me = agent.did;
    const lists = await Promise.all(items.map(async (item) => {
        try {
            const res = await agent.app.bsky.graph.getList({ list: item.value, limit: 1 });
            return mapLibraryList(res.data.list, !!item.pinned);
        } catch { return null; }
    }));
    return lists.filter((l): l is LibraryList => !!l && !l.uri.startsWith(`at://${me}/`));
};

/** Stops saving (and pinning) someone else's list. Throws on failure. */
export const unsaveList = async (uri: string) => {
    const prefs = await agent.app.bsky.actor.getPreferences();
    const others = prefs.data.preferences.filter((p) => p.$type !== 'app.bsky.actor.defs#savedFeedsPrefV2');
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    const items = (pref?.items ?? []).filter((it) => it.value !== uri);
    await agent.app.bsky.actor.putPreferences({ preferences: [...others, { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items }] });
};

/** Creates a list of mine. Throws on failure. */
export const createList = async (name: string, purpose: string = 'app.bsky.graph.defs#curatelist') => {
    if (!agent.did) throw new Error('createList: no session');
    const res = await agent.com.atproto.repo.createRecord({
        repo: agent.did,
        collection: 'app.bsky.graph.list',
        record: { $type: 'app.bsky.graph.list', name, purpose, createdAt: new Date().toISOString() },
    });
    return res.data;
}

/** Deletes a list of mine from my profile (for everyone), then, as Bluesky's app does, the records
 *  of the accounts in it. Throws when the list itself can't be deleted. */
export const deleteList = async (uri: string, { starterPack = false }: { starterPack?: boolean } = {}) => {
    if (!agent.did) throw new Error('deleteList: no session');
    const repo = agent.did;
    const rkey = uri.split('/').pop()!;
    // A starter pack's list: its starter pack goes too (as in Bluesky's app), or it would stay pointing at nothing.
    const pack = starterPack ? await findStarterPackOf(uri) : null;
    if (pack) await agent.com.atproto.repo.deleteRecord({ repo, collection: 'app.bsky.graph.starterpack', rkey: pack.rkey });
    await agent.com.atproto.repo.deleteRecord({ repo, collection: 'app.bsky.graph.list', rkey });
    try {
        let cursor: string | undefined;
        const items: string[] = [];
        for (let i = 0; i < 10; i++) {
            const res = await agent.com.atproto.repo.listRecords({ repo, collection: 'app.bsky.graph.listitem', limit: 100, cursor });
            items.push(...res.data.records.filter((r) => r.value?.list === uri).map((r) => r.uri.split('/').pop()!));
            cursor = res.data.cursor;
            if (!cursor) break;
        }
        for (let i = 0; i < items.length; i += 10) {
            await agent.com.atproto.repo.applyWrites({
                repo,
                writes: items.slice(i, i + 10).map(k => ({ $type: 'com.atproto.repo.applyWrites#delete', collection: 'app.bsky.graph.listitem', rkey: k })),
            });
        }
    } catch (e) { logger.error('Could not delete the list members', e); }
}

/** A list's details and accounts, with the record of each account in it (to take it out). Throws on failure. */
export const getListMembers = async (uri: string, cursor?: string) => {
    const { data } = await agent.app.bsky.graph.getList({ list: uri, limit: 50, cursor });
    const l = data.list;
    return {
        list: { ...mapLibraryList(l), description: l.description || '', muted: !!l.viewer?.muted, blocked: l.viewer?.blocked },
        members: data.items.map((i) => ({ user: mapProfileToUser(i.subject), itemUri: i.uri })),
        cursor: data.cursor,
    };
};

/** Whether a list is saved / pinned on Home (`savedFeedsPrefV2`, shared with the official app). Throws on failure. */
export const getListSaveState = async (uri: string) => {
    const prefs = await agent.app.bsky.actor.getPreferences();
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    const item = (pref?.items ?? []).find((it) => it.value === uri);
    return { saved: !!item, pinned: !!item?.pinned };
};

/** Saves a list (a feed of its accounts' posts in the official app), pins it on Home, or takes it away.
 *  Pinning saves it too. Throws on failure. */
export const setListSaved = async (uri: string, saved: boolean, pinned: boolean) => {
    const prefs = await agent.app.bsky.actor.getPreferences();
    const others = prefs.data.preferences.filter((p) => p.$type !== 'app.bsky.actor.defs#savedFeedsPrefV2');
    const pref = prefs.data.preferences.find((p) => p.$type === 'app.bsky.actor.defs#savedFeedsPrefV2') as AppBskyActorDefs.SavedFeedsPrefV2 | undefined;
    let items = [...(pref?.items ?? [])];
    const i = items.findIndex((it) => it.value === uri);
    if (!saved) items = items.filter((it) => it.value !== uri);
    else if (i >= 0) items[i] = { ...items[i], pinned };
    else items.push({ type: 'list', value: uri, pinned, id: Math.random().toString(36).substring(2, 9) });
    await agent.app.bsky.actor.putPreferences({ preferences: [...others, { $type: 'app.bsky.actor.defs#savedFeedsPrefV2', items }] });
};

/** Moderation lists: mute / block every account in them (Bluesky's own list subscription). Throw on failure. */
export const setModListMuted = async (uri: string, muted: boolean) => { muted ? await agent.muteModList(uri) : await agent.unmuteModList(uri); };
export const setModListBlocked = async (uri: string, blocked: boolean) => { blocked ? await agent.blockModList(uri) : await agent.unblockModList(uri); };

/** Changes a list of mine's name and description; the rest of its record stays as it is. Throws on failure. */
export const updateListDetails = async (uri: string, name: string, description: string) => {
    const repo = agent.did!;
    const rkey = uri.split('/').pop()!;
    const { data } = await agent.com.atproto.repo.getRecord({ repo, collection: 'app.bsky.graph.list', rkey });
    const record: Record<string, unknown> = { ...data.value, name };
    if (description) record.description = description; else delete record.description;
    delete record.descriptionFacets;
    await agent.com.atproto.repo.putRecord({ repo, collection: 'app.bsky.graph.list', rkey, record, swapRecord: data.cid });
    // A starter pack's list: the starter pack shows its own name and description, so they change with it.
    if (String(data.value.purpose).endsWith('#referencelist')) {
        const pack = await findStarterPackOf(uri);
        if (pack) {
            const packRecord: Record<string, unknown> = { ...pack.value, name };
            if (description) packRecord.description = description; else delete packRecord.description;
            delete packRecord.descriptionFacets;
            await agent.com.atproto.repo.putRecord({ repo, collection: 'app.bsky.graph.starterpack', rkey: pack.rkey, record: packRecord, swapRecord: pack.cid });
        }
    }
};

/** Adds an account to a list of mine; returns the record's URI (to take it out again). Throws on failure. */
export const addToList = async (listUri: string, did: string) => {
    const { data } = await agent.com.atproto.repo.createRecord({
        repo: agent.did!,
        collection: 'app.bsky.graph.listitem',
        record: { $type: 'app.bsky.graph.listitem', subject: did, list: listUri, createdAt: new Date().toISOString() },
    });
    return data.uri;
};

/** Takes an account out of a list of mine (its listitem record). Throws on failure. */
export const removeFromList = async (itemUri: string) => {
    await agent.com.atproto.repo.deleteRecord({ repo: agent.did!, collection: 'app.bsky.graph.listitem', rkey: itemUri.split('/').pop()! });
};

// -- ADDING SOMEONE TO MY LISTS / STARTER PACKS (profile ⋯ menu) --

/** One of my lists or starter packs, and whether an account is in it (`itemUri`: its record, to take it out). */
export interface Membership {
    uri: string;
    /** The list the account goes into (a starter pack's own list). */
    listUri: string;
    name: string;
    kind: 'list' | 'modlist' | 'pack';
    count: number;
    avatar?: string;
    itemUri?: string;
}

/** My lists (normal and moderation), each saying whether `did` is in it. Throws on failure. */
export const getMyListsFor = async (did: string): Promise<Membership[]> => {
    const { data } = await agent.app.bsky.graph.getListsWithMembership({ actor: did, limit: 100 });
    return data.listsWithMembership.map(({ list, listItem }) => ({
        uri: list.uri, listUri: list.uri, name: list.name,
        kind: list.purpose === 'app.bsky.graph.defs#modlist' ? 'modlist' : 'list',
        count: list.listItemCount ?? 0, avatar: list.avatar, itemUri: listItem?.uri,
    }));
};

/** My starter packs, each saying whether `did` is in it. Throws on failure. */
export const getMyStarterPacksFor = async (did: string): Promise<Membership[]> => {
    const { data } = await agent.app.bsky.graph.getStarterPacksWithMembership({ actor: did, limit: 100 });
    return data.starterPacksWithMembership.map(({ starterPack: sp, listItem }) => {
        const starterPack = sp as AppBskyGraphDefs.StarterPackView & { listItemCount?: number; record: { list?: string; name?: string } };
        return {
            uri: starterPack.uri, listUri: (starterPack.list?.uri ?? starterPack.record?.list)!, name: starterPack.record?.name ?? 'Starter pack',
            kind: 'pack' as const, count: starterPack.list?.listItemCount ?? starterPack.listItemCount ?? 0, itemUri: listItem?.uri,
        };
    });
};

/** A new starter pack of mine named `name`: its list (a `referencelist`), the starter pack record pointing at it,
 *  and me in it, as Bluesky's app does. Returns the list (people are added to the pack through it). Throws on failure. */
export const createStarterPack = async (name: string) => {
    if (!agent.did) throw new Error('createStarterPack: no session');
    const repo = agent.did;
    const list = await createList(name, 'app.bsky.graph.defs#referencelist');
    const pack = await agent.com.atproto.repo.createRecord({
        repo, collection: 'app.bsky.graph.starterpack',
        record: { $type: 'app.bsky.graph.starterpack', name, list: list.uri, createdAt: new Date().toISOString() },
    });
    await addToList(list.uri, repo);
    return { listUri: list.uri, packUri: pack.data.uri };
};

/** A new starter pack named `name` with `did` in it (and me). Throws on failure. */
export const createStarterPackWith = async (name: string, did: string) => {
    const { listUri } = await createStarterPack(name);
    if (did !== agent.did) await addToList(listUri, did);
};

/** My starter pack record whose list is `listUri`, if there is one. */
const findStarterPackOf = async (listUri: string) => {
    if (!listUri.includes('/app.bsky.graph.list/')) return null;
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
        const res = await agent.com.atproto.repo.listRecords({ repo: agent.did!, collection: 'app.bsky.graph.starterpack', limit: 100, cursor });
        const hit = res.data.records.find((r) => (r.value as { list?: string }).list === listUri);
        if (hit) return { rkey: hit.uri.split('/').pop()!, cid: hit.cid, value: hit.value as Record<string, unknown> };
        cursor = res.data.cursor;
        if (!cursor) break;
    }
    return null;
};

// -- SAVED POSTS (Bluesky's own bookmarks: private, the same as in the official app) --

/** My saved posts, newest first. Posts that were deleted or are blocked are left out. Throws on failure. */
export const getBookmarks = async (cursor?: string): Promise<{ posts: Post[], cursor?: string }> => {
    if (!agent.did) throw new Error('getBookmarks: no session yet');
    const res = await agent.app.bsky.bookmark.getBookmarks({ limit: 30, cursor });
    const posts = res.data.bookmarks
        .map((b) => b.item)
        .filter((item) => (item as AppBskyFeedDefs.PostView)?.author && (item as AppBskyFeedDefs.PostView)?.record)
        .map((item) => ({ ...mapPostToLocal(item as AppBskyFeedDefs.PostView), isBookmarked: true }));
    return { posts, cursor: res.data.cursor };
};

/** Saves a post. Throws on failure. */
export const createBookmark = async (uri: string, cid: string) => {
    await agent.app.bsky.bookmark.createBookmark({ uri, cid });
};

/** Removes a saved post (the post itself stays). Throws on failure. */
export const deleteBookmark = async (uri: string) => {
    await agent.app.bsky.bookmark.deleteBookmark({ uri });
};

// -- LIKES --
/** My liked posts, newest like first. Throws on failure. */
export const getLikedPosts = async (cursor?: string): Promise<{ posts: Post[], cursor?: string }> => {
    if (!agent.did) throw new Error('getLikedPosts: no session yet');
    const res = await agent.app.bsky.feed.getActorLikes({ actor: agent.did, limit: 30, cursor });
    const posts = res.data.feed
        .filter((item) => item.post)
        .map((item) => mapPostToLocal(item.post));
    return { posts, cursor: res.data.cursor };
};

// -- REAL CHAT (BSKY.CHAT) --

export const getConversations = async (cursor?: string, limit: number = 20): Promise<{ conversations: Conversation[], cursor?: string }> => {
    if (!agent.did) throw new Error('Not signed in');
    try {
        const { data } = await agent.api.chat.bsky.convo.listConvos({ limit, cursor }, { headers: { 'atproto-proxy': PROXY_CHAT_DID } });

        return { conversations: data.convos.map((c) => toConversation(c, agent.did)), cursor: data.cursor };
    } catch (e) {
        // Throw (never "no conversations"): the list retries instead of looking empty.
        logger.error("Failed to load conversations", e);
        throw e;
    }
};

export const getChatMessages = async (convoId: string): Promise<ChatMessage[]> => {
    if (!convoId) return [];
    if (!agent.did) throw new Error('Not signed in');
    try {
        const { data } = await agent.api.chat.bsky.convo.getMessages({ convoId, limit: 50 }, { headers: { 'atproto-proxy': PROXY_CHAT_DID } });

        return toChatMessages(data.messages, data.relatedProfiles, agent.did);
    } catch (e) {
        // Throw: an empty answer would wipe the open chat until the next refresh.
        logger.error("Failed to load messages", e);
        throw e;
    }
};

/** Sends a message; `replyTo` = the id of the message it answers. Throws on failure. */
export const sendChatMessage = async (convoId: string, text: string, replyTo?: string) => {
    if (!agent.did || !convoId || !text.trim()) return;
    try {
        await agent.api.chat.bsky.convo.sendMessage(
            { convoId, message: { text, ...(replyTo ? { replyTo: { messageId: replyTo } } : {}) } },
            { headers: { 'atproto-proxy': PROXY_CHAT_DID } }
        );
    } catch (e) {
        logger.error("Failed to send message", e);
        throw e;
    }
};

/**
 * How many messages I haven't read, in accepted conversations that aren't muted (requests and muted
 * conversations don't count). Asks Bluesky only for unread conversations. Throws on failure.
 */
export const countUnreadMessages = async (): Promise<number> => {
    if (!agent.did) throw new Error('Not signed in');
    let total = 0;
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
        const { data } = await agent.api.chat.bsky.convo.listConvos({ readState: 'unread', status: 'accepted', limit: 100, cursor }, { headers: { 'atproto-proxy': PROXY_CHAT_DID } });
        for (const c of data.convos) if (c.status !== 'request' && !c.muted) total += c.unreadCount ?? 0;
        cursor = data.cursor;
        if (!cursor || !data.convos.length) break;
    }
    return total;
};

export const updateReadStatus = async (convoId: string) => {
    if (!agent.did || !convoId) return;
    clearPhoneAlerts(`chat:${convoId}`);
    try {
        // We generally don't need to await this to block UI
        agent.api.chat.bsky.convo.updateRead(
            { convoId },
            { headers: { 'atproto-proxy': PROXY_CHAT_DID } }
        );
    } catch (e) {
        logger.warn("Failed to mark read", e);
    }
};

const chatCall = (method: 'muteConvo' | 'unmuteConvo' | 'leaveConvo' | 'acceptConvo' | 'updateRead', convoId: string) => {
    if (!agent.did) throw new Error('Not signed in');
    return agent.api.chat.bsky.convo[method]({ convoId }, { headers: { 'atproto-proxy': PROXY_CHAT_DID }, encoding: 'application/json' });
};
/** Adds or removes my emoji reaction on a message. Throws on failure. */
export const setMessageReaction = (convoId: string, messageId: string, value: string, on: boolean) => {
    if (!agent.did) throw new Error('Not signed in');
    const convo = agent.api.chat.bsky.convo;
    const opts = { headers: { 'atproto-proxy': PROXY_CHAT_DID }, encoding: 'application/json' as const };
    return on ? convo.addReaction({ convoId, messageId, value }, opts) : convo.removeReaction({ convoId, messageId, value }, opts);
};
/** Marks a conversation as read. Throws on failure. */
export const markConversationRead = (convoId: string) => { clearPhoneAlerts(`chat:${convoId}`); return chatCall('updateRead', convoId); };
/** Mutes or unmutes a conversation (no notifications). Throws on failure. */
export const setConversationMuted = (convoId: string, muted: boolean) => chatCall(muted ? 'muteConvo' : 'unmuteConvo', convoId);
/** Removes a conversation from my list (the other person keeps it). Throws on failure. */
export const leaveConversation = (convoId: string) => chatCall('leaveConvo', convoId);
/** Accepts a message request. Throws on failure. */
export const acceptConversation = (convoId: string) => chatCall('acceptConvo', convoId);
/** Deletes a message for me only (the other person still sees it). Throws on failure. */
export const deleteMessageForMe = (convoId: string, messageId: string) => {
    if (!agent.did) throw new Error('Not signed in');
    return agent.api.chat.bsky.convo.deleteMessageForSelf({ convoId, messageId }, { headers: { 'atproto-proxy': PROXY_CHAT_DID }, encoding: 'application/json' });
};
/** What a report is about, as AT Protocol's `createReport` wants it. */
export type ReportSubject =
    | { kind: 'account'; did: string }
    | { kind: 'record'; uri: string; cid?: string }
    | { kind: 'message'; did: string; convoId: string; messageId: string }
    /** A whole group chat, in the name of its owner. */
    | { kind: 'conversation'; did: string; convoId: string };

/**
 * Sends a report to a moderation service (the Report drawer). Bluesky's own
 * service gets it the usual way; any other one through the `atproto-proxy`
 * header. A record without its cid is looked up first. Throws on failure.
 */
export const submitReport = async (
    subject: ReportSubject,
    reasonType: string,
    details: string,
    serviceDid: string,
    bskyServiceDid: string,
) => {
    if (!agent.did) throw new Error('Not signed in');
    let body: { $type: string; [key: string]: unknown };
    if (subject.kind === 'account') body = { $type: 'com.atproto.admin.defs#repoRef', did: subject.did };
    else if (subject.kind === 'message') body = { $type: 'chat.bsky.convo.defs#messageRef', did: subject.did, convoId: subject.convoId, messageId: subject.messageId };
    else if (subject.kind === 'conversation') body = { $type: 'chat.bsky.convo.defs#convoRef', did: subject.did, convoId: subject.convoId };
    else {
        let cid = subject.cid;
        if (!cid) {
            const [, repo, collection, rkey] = subject.uri.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/) ?? [];
            if (!repo) throw new Error('Not a record');
            cid = (await agent.com.atproto.repo.getRecord({ repo, collection, rkey })).data.cid;
            if (!cid) throw new Error('Record not found');
        }
        body = { $type: 'com.atproto.repo.strongRef', uri: subject.uri, cid };
    }
    const client = serviceDid === bskyServiceDid ? agent : agent.withProxy('atproto_labeler', serviceDid);
    await client.createModerationReport({ reasonType, reason: details.trim() || undefined, subject: body });
};

/**
 * Sends one message to one person, in my chat with them (Bluesky makes it if it
 * doesn't exist yet). Used by the Share drawer: `embed` carries the shared post.
 * Throws on failure (e.g. they don't take messages from me).
 */
export const sendDirectMessage = async (did: string, message: ChatBskyConvoDefs.MessageInput) => {
    if (!agent.did || !did) throw new Error('Not signed in');
    const headers = { 'atproto-proxy': PROXY_CHAT_DID };
    const { data } = await agent.api.chat.bsky.convo.getConvoForMembers({ members: [did] }, { headers });
    await agent.api.chat.bsky.convo.sendMessage({ convoId: data.convo.id, message }, { headers });
};

/** Whether this person accepts a chat from me (their "Allow new messages from" setting, blocks).
 *  Throws on failure. */
export const canMessage = async (did: string): Promise<boolean> => {
    if (!agent.did || !did) throw new Error('Not signed in');
    const { data } = await agent.api.chat.bsky.convo.getConvoAvailability({ members: [did] }, { headers: { 'atproto-proxy': PROXY_CHAT_DID } });
    return !!data.canChat;
};

export const startConversation = async (did: string): Promise<Conversation> => {
    if (!agent.did || !did) throw new Error('Not signed in');
    try {
        const { data } = await agent.api.chat.bsky.convo.getConvoForMembers(
            { members: [did] },
            { headers: { 'atproto-proxy': PROXY_CHAT_DID } }
        );

        return toConversation(data.convo, agent.did);
    } catch (e) {
        // Throw: the reason (e.g. they only take messages from people they follow) is shown.
        logger.error("Failed to start conversation", e);
        throw e;
    }
};

export const getFollowers = async (actor: string, limit: number = 50, cursor?: string): Promise<{ users: User[], cursor?: string }> => {
    if (!canRead() || !actor) return { users: [] };
    try {
        const res = await agent.getFollowers({ actor, limit, cursor: cursor || undefined });
        const users = mapPeople(res.data.followers);
        return { users, cursor: res.data.cursor };
    } catch (e) {
        logger.error("Failed to fetch followers", e);
        return { users: [] };
    }
};

/** The people I follow who liked a post (Bluesky gives each like's account with whether I follow it). Reads up to
 *  `pages` pages of 100 likes. Throws on failure. */
export const getLikedByFollows = async (uri: string, pages = 5): Promise<User[]> => {
    if (!agent.did || !uri) throw new Error('getLikedByFollows: no session yet');
    const users: User[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < pages; page++) {
        const { data } = await agent.getLikes({ uri, limit: 100, cursor });
        for (const like of data.likes) {
            if (like.actor?.viewer?.following && like.actor.did !== agent.did) users.push(mapProfileToUser(like.actor));
        }
        cursor = data.cursor;
        if (!cursor) break;
    }
    return users;
};

/** The social line under a post (owner 2026-12-15, design `docs/history/design/round-12-15/social-pill.png`), the first
 *  that applies: people I follow who liked it → people I follow who follow its author (when I don't) → how many
 *  follow the author. Throws on failure. */
export type PostSocial =
    | { kind: 'liked' | 'followed'; people: User[]; count: number }
    | { kind: 'followers'; count: number; following: boolean; mine: boolean };
export const getPostSocial = async (post: { uri: string; likesCount: number; author: { id: string } }): Promise<PostSocial> => {
    if (!canRead()) throw new Error('getPostSocial: no session yet');
    const [liked, profile] = await Promise.all([
        post.likesCount > 0 ? getLikedByFollows(post.uri, 1) : Promise.resolve([] as User[]),
        // The author's whole profile: also kept for their profile card (`recentProfile`).
        agent.getProfile({ actor: post.author.id }).then((r) => { rememberProfile(mapProfileToUser(r.data)); return r.data; }),
    ]);
    if (liked.length) return { kind: 'liked', people: liked, count: liked.length };
    const mine = post.author.id === agent.did;
    const following = !!profile.viewer?.following;
    const known = profile.viewer?.knownFollowers;
    if (!mine && !following && known && known.count > 0 && known.followers?.length) {
        return { kind: 'followed', people: known.followers.map(mapProfileToUser), count: known.count };
    }
    return { kind: 'followers', count: profile.followersCount ?? 0, following, mine };
};

/** The followers of `actor` that I follow (all of them, a few pages). Throws on failure. */
export const getKnownFollowers = async (actor: string): Promise<User[]> => {
    if (!agent.did || !actor) return [];
    const users: User[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
        const res = await agent.app.bsky.graph.getKnownFollowers({ actor, limit: 100, cursor });
        users.push(...mapPeople(res.data.followers));
        cursor = res.data.cursor;
        if (!cursor) break;
    }
    return users;
};

export const getFollowing = async (actor: string, limit: number = 50, cursor?: string): Promise<{ users: User[], cursor?: string }> => {
    if (!canRead() || !actor) return { users: [] };
    try {
        const res = await agent.getFollows({ actor, limit, cursor: cursor || undefined });
        const users = mapPeople(res.data.follows);
        return { users, cursor: res.data.cursor };
    } catch (e) {
        logger.error("Failed to fetch following", e);
        return { users: [] };
    }
};
