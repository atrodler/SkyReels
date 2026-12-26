// The app opened with ?feedcheck: why Bluesky's "Video" brings the same posts on this device (owner 2026-12-26, TASKS "Video"
// stuck). It asks the feed as the app does and then changing one thing at a time, and shows which change brings other
// posts. Only counts and settings, nothing about the account. To be removed once the cause is known.
import { agent, askPlainly, currentHandle, sessionAccess } from './atp';
import { bskyFeedHeaders } from './feedFeedback';
import { withDeviceIds } from './deviceIds';
import { readDeviceSettings } from '../utils/deviceSettings';

const FEED = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/thevids';
type Answer = { status: number; uris: string[]; contexts: string[]; first?: { item: string; feedContext?: string; reqId?: string } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ask = async (headers: Record<string, string>, { ids = true, limit = 20, cache = 'no-store' as RequestCache } = {}): Promise<Answer> => {
    const path = `/xrpc/app.bsky.feed.getFeed?feed=${encodeURIComponent(FEED)}&limit=${limit}` as const;
    const init: RequestInit = { method: 'GET', headers, cache };
    const res = await askPlainly(path, ids ? withDeviceIds(path, init)! : init);
    const body = await res.json().catch(() => ({})) as { reqId?: string; feed?: { post: { uri: string }; feedContext?: string }[] };
    const feed = body.feed ?? [];
    return {
        status: res.status, uris: feed.map((i) => i.post.uri), contexts: [...new Set(feed.map((i) => i.feedContext ?? '-'))],
        first: feed[0] && { item: feed[0].post.uri, feedContext: feed[0].feedContext, reqId: body.reqId },
    };
};

const runFeedCheck = async (show: (text: string) => void) => {
    const lines: string[] = ['SkyReels · Video feed check', new Date().toISOString()];
    const say = (line: string) => { lines.push(line); show(lines.join('\n')); };
    for (let i = 0; i < 40 && !(agent.did && currentHandle()); i++) await wait(500);
    if (!agent.did) { say('Not signed in.'); return; }
    const own = await bskyFeedHeaders(FEED);
    const chosen = readDeviceSettings().contentLanguages;
    const language = (chosen.length ? chosen : [...new Set(navigator.languages.map((l) => l.split('-')[0]))]).join(',');
    say(`sign-in: ${sessionAccess()} · languages chosen in Settings: ${chosen.join(',') || 'none'} · sent: ${language}`);
    // What is kept on the device: names and sizes only, without the account's id.
    say(`kept: ${Object.keys(localStorage).map((k) => `${k.replace(/did:[a-z]+:[\w.:%-]+/g, '*')}=${localStorage.getItem(k)?.length ?? 0}`).sort().join(' ')}`);
    const databases = await indexedDB.databases?.().catch(() => []) ?? [];
    say(`databases: ${databases.map((d) => d.name).join(' ')} · caches: ${(await globalThis.caches?.keys().catch(() => []) ?? []).join(' ')} · app: ${import.meta.url.split('/').pop()}`);
    const asApp = { ...own, 'accept-language': language };
    let base: Answer | undefined;
    const compare = async (name: string, get: () => Promise<Answer>) => {
        try {
            const a = await get();
            const same = base ? a.uris.filter((u) => base!.uris.includes(u)).length : a.uris.length;
            say(`${name}: ${a.status}, ${a.uris.length} posts${base ? `, ${same} the same, first ${a.uris[0] === base.uris[0] ? 'THE SAME' : 'different'}` : ''} [${a.contexts.slice(0, 6).join(' ')}]`);
            return a;
        } catch (e) { say(`${name}: failed (${(e as Error).message})`); return undefined; }
    };
    base = await compare('1. as the app', () => ask(asApp));
    await wait(1500);
    await compare('2. again', () => ask(asApp));
    await compare('3. browser copy allowed', () => ask(asApp, { cache: 'default' }));
    await compare('4. without device ids', () => ask(asApp, { ids: false }));
    await compare('5. as a new device', () => ask({ ...asApp, 'x-atproto-device-id': crypto.randomUUID(), 'x-atproto-session-id': crypto.randomUUID() }, { ids: false }));
    await compare('6. only English', () => ask({ ...asApp, 'accept-language': 'en' }));
    await compare('7. without interests, place, time zone', () => ask({ 'accept-language': language }));
    await compare('8. 30 posts', () => ask(asApp, { limit: 30 }));
    if (base?.first) {
        // The post at the top, which the app has shown: is "seen" accepted, and does the feed then move on?
        try {
            const view = await agent.app.bsky.feed.getFeedGenerator({ feed: FEED });
            await agent.app.bsky.feed.sendInteractions(
                { feed: FEED, interactions: [{ ...base.first, event: 'app.bsky.feed.defs#interactionSeen' }] },
                { encoding: 'application/json', headers: { 'atproto-proxy': `${view.data.view.did}#bsky_fg` } },
            );
            say(`9. "seen" accepted by ${view.data.view.did}`);
        } catch (e) { say(`9. "seen" REFUSED (${(e as Error).message})`); }
        await wait(5000);
        await compare('10. after "seen"', () => ask(asApp));
    }
    say('Done.');
};

/** The report over the app, with a button to copy it. */
export const openFeedCheck = () => {
    const box = document.createElement('div');
    box.setAttribute('data-feed-check', '');
    box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000;color:#fff;padding:16px;overflow:auto;font:13px/1.6 monospace;user-select:text;-webkit-user-select:text';
    const text = document.createElement('pre');
    text.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 16px';
    text.textContent = 'Checking…';
    const copy = document.createElement('button');
    copy.textContent = 'Copy';
    copy.style.cssText = 'background:#fff;color:#000;border:0;border-radius:99px;padding:12px 24px;font:700 14px sans-serif';
    copy.onclick = () => { void navigator.clipboard.writeText(text.textContent ?? '').then(() => { copy.textContent = 'Copied'; }); };
    box.append(text, copy);
    document.body.append(box);
    void runFeedCheck((t) => { text.textContent = t; });
};
