import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import type { Post } from '../../types';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { useShowViewCountsMutation, useViewCountPrefs } from '../../hooks/usePreferences';
import { notify } from '../../services/notices';

/*
 * What a tap on my post's "1.8K views" opens (owner 2026-12-26, docs/history/design/post-views/options-2.png, "E"):
 * the whole number, what it means and Bluesky's own setting to stop showing it.
 */
const ViewsDrawer: React.FC = () => {
    const { setViewsPost } = useStoreSetters();
    const { viewsPost } = useUIState();
    // Keeps showing what it showed while it slides away.
    const [post, setPost] = useState<Post | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const isOpen = !!viewsPost;
    const close = () => setViewsPost(null);
    const { data: prefs } = useViewCountPrefs(isOpen);
    const mutation = useShowViewCountsMutation();

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (viewsPost) {
            setPost(viewsPost);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [viewsPost]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    useBackOverlay('views', isOpen, (open) => { if (!open) close(); });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            close();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    if (!isRendered || !post) return null;
    const count = post.viewsCount ?? 0;
    const show = prefs?.show ?? true;

    return (
        <div className="sheet-place absolute inset-0 z-[955] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label="Post views"
                data-views-drawer
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[28px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-2.5 pointer-events-none" />
                <div className="px-5 pt-5 desk:pt-1.5" style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
                    <div className="flex items-center gap-3.5">
                        <span className="w-12 h-12 shrink-0 rounded-full bg-white/10 border border-white/10 flex items-center justify-center text-white"><Icons.Eye size={22} /></span>
                        <div>
                            <div data-views-total className="text-[24px] leading-[26px] font-black tracking-tight text-white">{count.toLocaleString('en-US')}</div>
                            <div className="text-[12px] font-semibold text-zinc-400">{count === 1 ? 'view' : 'views'}</div>
                        </div>
                    </div>
                    <p className="mt-4 text-[13px] leading-[19px] text-zinc-300">About how many times people saw this post on Bluesky. Only you can see this number.</p>
                    <button
                        role="switch"
                        aria-checked={show}
                        disabled={!prefs}
                        onClick={() => mutation.mutate(!show, { onError: () => notify("Couldn't save this setting", 'CircleAlert') })}
                        className="mt-4 w-full h-[50px] px-4 flex items-center rounded-2xl bg-white/5 border border-white/5 text-left text-[13px] font-semibold text-white disabled:opacity-50 active:bg-white/10 transition-colors"
                    >
                        <span className="flex-1">Show views on my posts</span>
                        <span className={`relative w-9 h-[22px] shrink-0 rounded-full transition-colors ${show ? 'bg-blue-500' : 'bg-white/15'}`}>
                            <span className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white transition-transform ${show ? 'translate-x-[14px]' : ''}`} />
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ViewsDrawer;
