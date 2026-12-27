import React, { useEffect, useRef, useState } from 'react';
import { Icons, type IconType } from '../../constants';
import { useStoreSetters, useUIState, type HashtagTarget } from '../../store/useAppStore';
import { useAppActions } from '../../store/appContext';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { usePreferencesQuery, usePreferencesMutation } from '../../hooks/usePreferences';
import { addMutedWord, removeMutedWord } from '../../services/preferences';
import { agent } from '../../services/atp';
import { notify } from '../../services/notices';
import { newTagMute, tagMutes } from '../../utils/tagMutes';

/*
 * What a tap on a #hashtag opens (owner 2026-12-25, design "B" made more compact,
 * docs/history/design/hashtag-menu/options-1.png): the words on the left, a one-colour icon on the right, in four
 * boxes: search (everyone's posts / the author's) · post · copy · mute. Opened with `openHashtag` (App's actions).
 */

/** How long "Copied" stays before the menu closes. */
const COPIED_MS = 800;

const Row: React.FC<{ id: string; icon: IconType; onClick: () => void; children: React.ReactNode }> = ({ id, icon: Icon, onClick, children }) => (
    <button data-hashtag-row={id} onClick={onClick} className="w-full h-[43px] flex items-center gap-3 px-3.5 text-left text-[13px] font-semibold text-white active:bg-white/10 transition-colors">
        <span className="flex-1 min-w-0 truncate">{children}</span>
        <Icon size={17} strokeWidth={1.9} className="shrink-0 text-zinc-300" />
    </button>
);
const Group: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div data-hashtag-group className="bg-white/5 rounded-xl overflow-hidden border border-white/5 divide-y divide-white/5">{children}</div>
);

const HashtagMenu: React.FC = () => {
    const { setHashtagTarget } = useStoreSetters();
    const { hashtagTarget } = useUIState();
    const { searchPosts, postWithText } = useAppActions();
    // Keeps showing what it showed while it slides away.
    const [target, setTarget] = useState<HashtagTarget | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [copied, setCopied] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const isOpen = !!hashtagTarget;
    const close = () => setHashtagTarget(null);
    const { data: prefs } = usePreferencesQuery(isOpen);
    const preferencesMutation = usePreferencesMutation();

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (hashtagTarget) {
            setTarget(hashtagTarget);
            setCopied(false);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [hashtagTarget]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    // Transient, like the other menus: the search or the composer it opens takes its back step.
    useBackOverlay('hashtagMenu', isOpen, (open) => { if (!open) close(); }, { transient: true });

    useEffect(() => {
        if (!copied) return;
        const t = setTimeout(close, COPIED_MS);
        return () => clearTimeout(t);
    }, [copied]);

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

    if (!isRendered || !target) return null;
    const { tag, author } = target;
    const hashtag = `#${tag}`;
    const handle = author?.handle.replace('@', '');
    const isMine = !!author && author.id === agent.did;
    const mutes = tagMutes(prefs?.moderationPrefs.mutedWords, tag);
    const isMuted = mutes.length > 0;
    const name = <span className="text-blue-400">{hashtag}</span>;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(hashtag);
            setCopied(true);
        } catch {
            notify(`Couldn't copy ${hashtag}`);
        }
    };

    const toggleMute = () => {
        close();
        const word = newTagMute(tag);
        preferencesMutation.mutate(isMuted ? {
            run: async () => { for (const m of mutes) await removeMutedWord(m); },
            optimistic: (p) => ({ ...p, moderationPrefs: { ...p.moderationPrefs, mutedWords: p.moderationPrefs.mutedWords.filter((w) => !mutes.includes(w)) } }),
        } : {
            run: () => addMutedWord(word),
            optimistic: (p) => ({ ...p, moderationPrefs: { ...p.moderationPrefs, mutedWords: [...p.moderationPrefs.mutedWords, word] } }),
        }, {
            onSuccess: () => notify(`${hashtag} ${isMuted ? 'unmuted' : 'muted'}`, isMuted ? 'Eye' : 'VolumeX'),
            onError: () => notify(`Couldn't ${isMuted ? 'unmute' : 'mute'} ${hashtag}`, 'CircleAlert'),
        });
    };

    return (
        <div className="sheet-place absolute inset-0 z-[955] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label={`Options for ${hashtag}`}
                data-hashtag-menu
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[28px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-2.5 mb-2.5 pointer-events-none" />
                <div className="px-3 space-y-1.5" style={{ paddingBottom: 'calc(14px + env(safe-area-inset-bottom))' }}>
                    <Group>
                        <Row id="posts" icon={Icons.Search} onClick={() => searchPosts(hashtag)}>See {name} posts</Row>
                        {handle && (
                            <Row id="by-user" icon={Icons.UserSearch} onClick={() => searchPosts(`from:${handle} ${hashtag}`)}>
                                {isMine ? <>See my {name} posts</> : <>See {name} posts by @{handle}</>}
                            </Row>
                        )}
                    </Group>
                    <Group><Row id="post" icon={Icons.SquarePen} onClick={() => postWithText(hashtag)}>Post with {name}</Row></Group>
                    <Group><Row id="copy" icon={copied ? Icons.Check : Icons.Copy} onClick={copy}>{copied ? 'Copied' : <>Copy {name}</>}</Row></Group>
                    <Group><Row id="mute" icon={isMuted ? Icons.Volume2 : Icons.VolumeX} onClick={toggleMute}>{isMuted ? 'Unmute' : 'Mute'} {name}</Row></Group>
                </div>
            </div>
        </div>
    );
};

export default HashtagMenu;
