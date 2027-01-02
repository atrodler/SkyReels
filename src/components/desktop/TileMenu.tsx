import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Icons, type IconType } from '../../constants';
import { useLikeMutation, useUnlikeMutation } from '../../hooks/useQueries';
import { notify } from '../../services/notices';
import { requireAccount } from '../../services/signIn';
import { useAppActions } from '../../store/appContext';
import { useStoreSetters } from '../../store/useAppStore';
import { openInNewTab } from '../../utils/address';
import { updatePostInCache } from '../../utils/cacheUtils';
import { postLink, saveImage } from '../../utils/share';
import { setTileMenu, type TileMenuAt } from '../../utils/tileMenu';

interface Row { id: string; icon: IconType; label: string; keys?: string; run: () => void; on?: boolean; line?: boolean }

/** As long as `tile-menu-out` (index.css). */
const CLOSE_MS = 120;

/** The right button on a tile (big screens): the post's actions without opening it. Under the pointer, inside the window. While it
 *  is open nothing else takes the mouse: a click anywhere outside only closes it (owner 2026-12-31). */
const TileMenu: React.FC<TileMenuAt> = ({ post, x, y }) => {
    const box = useRef<HTMLDivElement>(null);
    const [at, setAt] = useState<{ left: number; top: number; transformOrigin: string } | null>(null);
    const [leaving, setLeaving] = useState(false);
    const { toggleBookmark, isPostSaved, openPostMenu } = useAppActions();
    const { setShareTarget, setShareDrawerOpen, setIsPaused } = useStoreSetters();
    const queryClient = useQueryClient();
    const like = useLikeMutation(), unlike = useUnlikeMutation();
    const saved = isPostSaved(post);

    const toggleLike = async () => {
        if (!requireAccount('like', { post })) return;
        const liked = !post.isLiked;
        try {
            const res = liked ? await like.mutateAsync({ uri: post.uri, cid: post.cid }) : post.likeUri ? await unlike.mutateAsync({ postUri: post.uri, likeUri: post.likeUri }) : undefined;
            const now = { isLiked: liked, likeUri: liked && res && 'uri' in res ? res.uri : undefined };
            // On the lists' copy and on this very one (grids that aren't in those lists): opened next, it has its heart.
            Object.assign(post, now);
            updatePostInCache(queryClient, post.uri, (p) => ({ ...p, ...now }));
            notify(liked ? 'Liked' : 'Like removed', liked ? 'Check' : 'Trash2');
        } catch { notify(liked ? 'Couldn\'t like it' : 'Couldn\'t remove the like', 'CircleAlert'); }
    };
    const savePhoto = async () => {
        try {
            const blob = await (await fetch(post.images?.[0] ?? post.imageUrl)).blob();
            await saveImage(blob, `skyreels-${post.uri.split('/').pop()}.${(blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`);
            notify('Photo saved', 'Check');
        } catch { notify('Couldn\'t save the photo', 'CircleAlert'); }
    };
    const rows: Row[] = [
        { id: 'tab', icon: Icons.ExternalLink, label: 'Open in a new tab', run: () => openInNewTab(post) },
        { id: 'like', icon: Icons.Heart, label: post.isLiked ? 'Unlike' : 'Like', keys: 'L', on: post.isLiked, run: () => { void toggleLike(); } },
        { id: 'save', icon: Icons.Bookmark, label: saved ? 'Remove from saved' : 'Save', keys: 'B', on: saved, run: () => {
            void toggleBookmark(post).then((ok) => ok !== null && notify(ok ? (saved ? 'Removed from saved' : 'Saved to your library') : saved ? 'Couldn\'t remove it from saved' : 'Couldn\'t save it', ok ? 'Bookmark' : 'CircleAlert'));
        } },
        { id: 'share', icon: Icons.Share, label: 'Share', keys: 'S', run: () => { setShareTarget({ type: 'POST', data: post }); setShareDrawerOpen(true); setIsPaused(true); } },
        { id: 'copy', icon: Icons.Link, label: 'Copy link', line: true, run: () => { navigator.clipboard.writeText(postLink(post)).then(() => notify('Link copied'), () => notify('Couldn\'t copy the link')); } },
        ...(!post.videoUrl && post.imageUrl ? [{ id: 'photo', icon: Icons.Download, label: 'Save photo', run: () => { void savePhoto(); } }] : []),
        { id: 'more', icon: Icons.MoreHorizontal, label: 'More', keys: '.', line: true, run: () => openPostMenu(post, true) },
    ];
    const choose = (row: Row) => { setTileMenu(null); row.run(); };
    const now = useRef({ rows, choose });
    now.current = { rows, choose };

    useLayoutEffect(() => {
        // Its size without the opening animation's scale; it grows from the pointer.
        const { offsetWidth: w, offsetHeight: h } = box.current!;
        const left = x + w + 8 > innerWidth ? x - w : x, top = Math.max(8, Math.min(y, innerHeight - h - 8));
        setAt({ left, top, transformOrigin: `${x - left}px ${y - top}px` });
    }, [x, y]);
    useEffect(() => {
        const close = () => setLeaving(true);
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const buttons = [...box.current!.querySelectorAll('button')], here = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const row = now.current.rows.find((r) => r.keys?.toLowerCase() === e.key.toLowerCase());
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowDown') buttons[(here + 1) % buttons.length].focus();
            else if (e.key === 'ArrowUp') buttons[(Math.max(here, 0) + buttons.length - 1) % buttons.length].focus();
            else if (row) now.current.choose(row);
            else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') return;
            e.preventDefault(); e.stopImmediatePropagation();
        };
        window.addEventListener('blur', close);
        window.addEventListener('resize', close);
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('blur', close);
            window.removeEventListener('resize', close);
            window.removeEventListener('keydown', onKey, true);
        };
    }, []);
    useEffect(() => {
        if (!leaving) return;
        const t = setTimeout(() => setTileMenu(null), CLOSE_MS);
        return () => clearTimeout(t);
    }, [leaving]);

    return (<>
        <div data-tile-menu-behind className={`fixed inset-0 z-[389] ${leaving ? 'pointer-events-none' : ''}`} onClick={() => setLeaving(true)} onWheel={() => setLeaving(true)}
            onContextMenu={(e) => { e.preventDefault(); setLeaving(true); }} />
        <div ref={box} data-tile-menu role="menu" aria-label="Post" onContextMenu={(e) => e.preventDefault()}
            className="fixed z-[390] w-[246px] p-[7px] rounded-[18px] bg-[#0d0d0f]/95 border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.65)] text-white" data-leaving={leaving || undefined}
            style={at ?? { left: x, top: y, visibility: 'hidden' }}>
            {rows.map((row) => (
                <React.Fragment key={row.id}>
                    {row.line && <div className="h-px mx-2 my-[5px] bg-white/10" />}
                    <button role="menuitem" data-tile-action={row.id} onClick={() => choose(row)} onPointerEnter={(e) => e.currentTarget.focus()}
                        className="w-full h-9 px-2.5 flex items-center gap-[11px] rounded-[10px] text-[13px] font-semibold text-left outline-none focus:bg-white/10">
                        <row.icon size={16} className={row.on ? (row.id === 'like' ? 'text-pink-500 fill-current' : 'fill-current') : ''} />
                        <span className="flex-1">{row.label}</span>
                        {row.keys && <kbd aria-hidden="true" className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center rounded-md bg-white/10 border border-white/15 text-[11px] font-bold font-sans">{row.keys}</kbd>}
                    </button>
                </React.Fragment>
            ))}
        </div>
    </>);
};
export default TileMenu;
