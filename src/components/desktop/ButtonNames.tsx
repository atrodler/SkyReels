import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SHORTCUTS, keyName } from './shortcuts';

/** The mouse rests this long on a button before its name shows; less when another one's was just showing. */
const WAIT_MS = 350, AGAIN_MS = 300;
const GAP = 10, EDGE = 8;

/** The shortcut of a post's button, by what the button is called. */
const IN_POST: Record<string, string> = {
    Like: 'post:like', Unlike: 'post:like', Comments: 'post:comments', 'Repost or quote': 'post:repost', Share: 'post:share', 'More options': 'post:menu',
    'Next post': 'post:next', 'Previous post': 'post:previous', 'Next photo': 'post:right', 'Previous photo': 'post:left',
    'Look closely': 'post:zoom', Play: 'post:play', Mute: 'sound', Unmute: 'sound',
};
const KEYS = new Map(SHORTCUTS.flatMap((g) => g.rows).map((s) => [s.id, s.keys]));

const isFolded = (el: Element) => !!el.closest('[data-sidebar="compact"]') && el.matches('[data-side-row], [data-account-card]');

/** The button under the mouse, if only an icon says what it does. Never in the composer. */
const iconButton = (target: EventTarget | null): HTMLElement | null => {
    const el = (target as Element | null)?.closest?.<HTMLElement>('button, a, [role="button"]');
    if (!el || el.closest('[data-composer]') || !(el.getAttribute('aria-label') || el.title)) return null;
    if (isFolded(el)) return el;
    return el.querySelector('svg') && !el.querySelector('img') && !/\p{L}/u.test(el.textContent ?? '') ? el : null;
};

const shortcutOf = (el: HTMLElement, name: string): string | undefined => {
    const id = el.dataset.sideRow ?? ('accountCard' in el.dataset ? 'accounts' : 'sidebarToggle' in el.dataset ? 'menu' : undefined);
    if (id) return KEYS.get(id);
    if ('fullControl' in el.dataset) return 'escape';
    return el.closest('[data-post-stage]') ? KEYS.get(IN_POST[name]) : undefined;
};

/** Big screens: the name of a button that is only an icon, and its key, beside it under the mouse (owner 2027-01-02, "A" in
 *  docs/history/design/names-notices/). It takes the place of the browser's own yellow-box name (`title`). */
export default function ButtonNames() {
    const [shown, setShown] = useState<{ el: HTMLElement; name: string; keys?: string } | null>(null);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let over: HTMLElement | null = null;
        let hiddenAt = -Infinity;
        let isShown = false;
        let title: string | null = null;
        const leave = () => {
            clearTimeout(timer);
            if (title !== null && over && !over.title) over.title = title;
            title = null; over = null;
            if (isShown) { isShown = false; hiddenAt = performance.now(); setShown(null); }
        };
        const onOver = (e: PointerEvent) => {
            if (e.pointerType !== 'mouse') return;
            const el = iconButton(e.target);
            if (el === over) return;
            leave();
            if (!el || e.buttons) return;
            over = el;
            timer = setTimeout(() => {
                if (!el.isConnected) return;
                const name = el.getAttribute('aria-label') || el.title;
                if (el.title) { title = el.title; el.removeAttribute('title'); }
                isShown = true;
                setShown({ el, name, keys: shortcutOf(el, name) });
            }, performance.now() - hiddenAt < AGAIN_MS ? 0 : WAIT_MS);
        };
        // A click or a key does something: the name goes until the mouse comes back to a button.
        const hush = () => { const el = over; leave(); over = el; };
        window.addEventListener('pointerover', onOver);
        window.addEventListener('pointerdown', hush, true);
        window.addEventListener('keydown', hush, true);
        window.addEventListener('scroll', hush, true);
        window.addEventListener('wheel', hush, { capture: true, passive: true });
        document.documentElement.addEventListener('pointerleave', leave);
        return () => {
            leave();
            window.removeEventListener('pointerover', onOver);
            window.removeEventListener('pointerdown', hush, true);
            window.removeEventListener('keydown', hush, true);
            window.removeEventListener('scroll', hush, true);
            window.removeEventListener('wheel', hush, true);
            document.documentElement.removeEventListener('pointerleave', leave);
        };
    }, []);

    // Beside the post's buttons and the folded menu; under the rest, or over them at the bottom of the window.
    useLayoutEffect(() => {
        if (!shown || !box.current) return;
        const r = shown.el.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = box.current;
        const beside = shown.el.closest('[data-sidebar]') ? 1 : shown.el.closest('.post-side, [data-volume]') ? -1 : 0;
        const x = beside === 1 ? r.right + GAP : beside === -1 && r.left - GAP - w > EDGE ? r.left - GAP - w : beside === -1 ? r.right + GAP : r.left + r.width / 2 - w / 2;
        const y = beside ? r.top + r.height / 2 - h / 2 : r.bottom + GAP + h > innerHeight - EDGE ? r.top - GAP - h : r.bottom + GAP;
        box.current.style.left = `${Math.round(Math.min(innerWidth - EDGE - w, Math.max(EDGE, x)))}px`;
        box.current.style.top = `${Math.round(y)}px`;
    }, [shown]);

    return shown && createPortal(
        <div ref={box} data-button-name aria-hidden="true" className="fixed z-[9999] h-[30px] pl-3 pr-1.5 flex items-center gap-2 rounded-[10px] bg-[#16181b] border border-white/15 text-white text-[12.5px] font-bold whitespace-nowrap shadow-[0_8px_20px_rgba(0,0,0,.45)] pointer-events-none animate-fade-in">
            <span className={shown.keys ? '' : 'pr-1.5'}>{shown.name}</span>
            {shown.keys?.split(' ').map((k) => (
                <kbd key={k} className="min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-[5px] bg-white/[.14] border border-white/20 text-[10.5px] font-bold font-sans">{keyName(k)}</kbd>
            ))}
        </div>, document.body);
}
