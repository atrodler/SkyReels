import { useEffect, useRef } from 'react';
import { getPostOnScreen } from '../utils/desktop';
import { isClosing, letGoOfClosed, lightNextPrompt } from './usePromptKeys';
import { backToPage } from '../utils/escapeOrder';
import { SHORTCUTS } from '../components/desktop/shortcuts';

const BY_KEYS = new Map(SHORTCUTS.flatMap((g) => g.rows).filter((s) => !s.told).flatMap((s) => [s.keys, ...(s.also ? [s.also] : [])].map((k) => [k, s.id] as const)));
/** The first key of the ones pressed one after the other, and how long it waits for the second. */
const FIRST = 'g', WAIT_MS = 1500;
/** The ones that go on while a key is held down. */
const HELD = ['post:next', 'post:previous', 'post:right', 'post:left'];

/** What they open is a prompt over the page: its first choice is lit, the arrows go through the rest. */
const PROMPTS = ['post:repost', 'post:share', 'post:menu', 'post:author', 'accounts', 'settings', 'myfeeds', 'Saved', 'Likes', 'Lists', 'History'];

/** Big screens: the keyboard shortcuts (their list: components/desktop/shortcuts.ts). `run` does the ones that aren't
 *  about moving through posts; not while writing or with something open on top. */
export function useDesktopKeys(enabled: boolean, run: (id: string) => void) {
    const firstAt = useRef(-Infinity);
    useEffect(() => {
        if (!enabled) return;
        const onKey = (e: KeyboardEvent) => {
            letGoOfClosed();
            const el = (document.activeElement ?? e.target) as HTMLElement;
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || el.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="listbox"]')) return;
            if ([...document.querySelectorAll('[aria-modal="true"]')].some((x) => !isClosing(x))) return;
            // Space on a focused button presses that button.
            if (e.key === ' ' && el.closest?.('button, a')) return;
            const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
            if (key === 'shift') return;
            const second = performance.now() - firstAt.current < WAIT_MS;
            firstAt.current = -Infinity;
            if (!second && key === FIRST) { firstAt.current = performance.now(); return; }
            const id = BY_KEYS.get(second ? `${FIRST} ${key}` : key);
            if (!id) return;
            const at = getPostOnScreen();
            if ((id.startsWith('post:') || id === 'full' || id === 'sound') && !at) return;
            e.preventDefault();
            if (id.startsWith('post:')) backToPage();
            if (e.repeat && !HELD.includes(id)) return;
            if (id === 'post:next') at?.step(1);
            else if (id === 'post:previous') at?.step(-1);
            else if (id === 'post:right') at?.side(1);
            else if (id === 'post:left') at?.side(-1);
            else if (id === 'post:zoom') at?.zoom();
            else if (id === 'post:play') at?.togglePause();
            else if (id === 'post:like') at?.like();
            else if (id === 'post:more') at?.feedback('more');
            else if (id === 'post:less') at?.feedback('less');
            else { run(id); if (PROMPTS.includes(id)) lightNextPrompt(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
}
