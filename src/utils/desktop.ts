import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Post } from '../types';
import type { SidePage } from './sideMode';

/** The big-screen layout (docs/specs/desktop.md): tablets, notebooks, PCs. A phone on its side is too short for it.
 *  The same condition as the `desk:` classes (src/index.css): change both together. */
const DESKTOP = '(min-width: 768px) and (min-height: 560px)';
/** Wide enough for the menu with its names all the time; narrower, only its icons. */
const ROOMY = '(min-width: 1100px)';
/** Wide enough for the comments beside the post; narrower, they open over it. */
const BESIDE = '(min-width: 1000px)';

/** Wide enough for two columns at the right at once, with the page at its narrowest and the menu in icons (the sizes in
 *  components/desktop/layout.ts: 88 + 440 + 2 × 350 + the gaps). */
const TWO = '(min-width: 1252px)';
/** A big one: two at once always. On a smaller one, only beside a pinned one (owner 2026-12-29). */
const TWO_ALWAYS = '(min-width: 1700px)';
/** The same as TWO with the menu's names; narrower, it keeps to its icons while there are two. */
const TWO_ROOMY = '(min-width: 1420px)';

/** One of each for the whole app: every post, row and button asks, on every draw. */
const media = new Map<string, { subscribe: (notify: () => void) => () => void; matches: () => boolean }>();
const mediaOf = (query: string) => {
    let m = media.get(query);
    if (!m) {
        const list = window.matchMedia(query);
        m = {
            subscribe: (notify) => { list.addEventListener('change', notify); return () => list.removeEventListener('change', notify); },
            matches: () => list.matches,
        };
        media.set(query, m);
    }
    return m;
};
const useMedia = (query: string) => { const m = mediaOf(query); return useSyncExternalStore(m.subscribe, m.matches); };
/** The page column this is in, if any (components/app/PagePlace.tsx), and where its open post goes: the page. */
export const PageColumn = createContext<{ id: SidePage; host: HTMLElement | null } | null>(null);
/** Whatever the place: also inside a page column. */
export const useBigScreen = () => useMedia(DESKTOP);
/** A page that is a column has a phone's width, so it takes the phone's shape: false in there. */
export const useDesktop = () => { const column = useContext(PageColumn); return useBigScreen() && !column; };
export const useRoomy = () => useMedia(ROOMY);
export const useTwoColumns = () => useMedia(TWO);
export const useTwoAlways = () => useMedia(TWO_ALWAYS);
export const useRoomyWithTwo = () => useMedia(TWO_ROOMY);
export const usePanelBeside = () => useMedia(BESIDE);

/** The post on screen (big screens only): the glow behind the app, the open comments and the keyboard follow it. */
export interface PostOnScreen {
    post: Post;
    /** Next (1) / previous (-1) post of its feed. */
    step: (dir: 1 | -1) => void;
    /** Next / previous photo of its carousel or post of its thread. */
    side: (dir: 1 | -1) => void;
    togglePause: () => void;
    /** Its video now, if it is one. */
    video: () => HTMLVideoElement | null;
    /** Its photo, closer (none on a video or a text post). */
    zoom: () => void;
    /** What its buttons do. */
    like: () => void;
    comments: () => void;
    repost: () => void;
    share: () => void;
    menu: () => void;
    /** "Show more / less like this", with its face over the post. */
    feedback: (kind: 'more' | 'less') => void;
}
let onScreen: PostOnScreen | null = null;
const listeners = new Set<() => void>();
export const setPostOnScreen = (p: PostOnScreen | null) => { onScreen = p; listeners.forEach((l) => l()); };
export const getPostOnScreen = () => onScreen;
export const usePostOnScreen = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getPostOnScreen);
/** The same, once, outside a component. */
export const isDesktop = () => mediaOf(DESKTOP).matches();
/** A panel opened now sits beside the page. */
export const isPanelBeside = () => isDesktop() && mediaOf(BESIDE).matches();
