import React, { Suspense, useState, useEffect, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useBackOverlay } from '../../hooks/useBackState';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { Icons } from '../../constants';
import { User, Post, ErrorLike } from '../../types';
import { createPost, getMyLists, getPostInteractionDefaults, savePostInteractionDefaults, signedInUser, type LibraryList } from '../../services/atp';
import { gifLink, type Gif } from '../../services/gifs';
import { LANGUAGES, languageName, readDeviceSettings } from '../../utils/deviceSettings';
import { readDrafts, saveDraft, deleteDraft, type Draft, type DraftPost } from '../../utils/drafts';
import { lazyOnOpen } from '../../utils/lazyOnOpen';
const EmojiDrawer = lazyOnOpen(() => import('../drawers/EmojiDrawer'));
import { loadPart } from '../../utils/newVersion';
import { isDesktop } from '../../utils/desktop';
const CameraCapture = React.lazy(() => loadPart(() => import('../desktop/CameraCapture')));
import { useSideMode } from '../../utils/sideMode';
import { DropArea } from '../desktop/DropArea';
import SideModeButton from '../shared/SideModeButton';
import SubDrawer, { Group, GroupTitle } from './SubDrawer';
import CropEditor from './CropEditor';
import GifPicker from './GifPicker';
import StartScreen from './StartScreen';
import { notify } from '../../services/notices';
import { accountLocal } from '../../utils/accountStorage';

interface CreatePostModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentUser?: User | null;
    quotedPost?: Post | null;
    /** Words already written when it opens ("Post with #hashtag"). */
    initialText?: string;
}

/** Bluesky's limit: 300 characters (graphemes: an emoji counts as one) per post. */
const MAX_CHARS = 300;
const MAX_ALT = 2000;
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s: string): string[] => segmenter ? Array.from(segmenter.segment(s), (g) => g.segment) : Array.from(s);

/** Content-warning self-labels Bluesky offers for media: one adult level and/or graphic media. */
const ADULT_LABELS = [
    { val: 'sexual', name: 'Suggestive', desc: 'Pictures meant for adults' },
    { val: 'nudity', name: 'Nudity', desc: 'Artistic or non-erotic nudity' },
    { val: 'porn', name: 'Adult', desc: 'Sexual activity or erotic nudity' },
];
const GRAPHIC_LABEL = { val: 'graphic-media', name: 'Graphic media', desc: 'Violence, blood or injury' };
const labelName = (val: string) => [...ADULT_LABELS, GRAPHIC_LABEL].find((l) => l.val === val)?.name ?? val;

const MAX_LANGS = 3;
const RECENT_LANGS_KEY = 'skyreels_recent_post_langs';
const readRecentLangs = (): string[] => {
    try { const v = JSON.parse(accountLocal.getItem(RECENT_LANGS_KEY) || '[]'); return Array.isArray(v) ? v.filter((c) => typeof c === 'string') : []; } catch { return []; }
};
const rememberLangs = (langs: string[]) => {
    const next = [...langs, ...readRecentLangs().filter((c) => !langs.includes(c))].slice(0, 6);
    try { accountLocal.setItem(RECENT_LANGS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
};
/** Settings → post language, else the device's language, else English. */
const defaultLangs = () => {
    const chosen = readDeviceSettings().postLanguage;
    if (chosen) return [chosen];
    const device = (typeof navigator !== 'undefined' ? navigator.language || '' : '').slice(0, 2).toLowerCase();
    return [LANGUAGES.some((l) => l.code === device) ? device : 'en'];
};

const isVideo = (f?: File) => !!f && f.type.startsWith('video/');
/** Bluesky's limit for a video: 3 minutes. */
const MAX_VIDEO_SECONDS = 180;
const videoLength = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let seq = 0;
const uid = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** A picture or video of a post, with its preview address and ALT text. */
interface Media { id: string; file: File; url: string; alt: string }
/** One post of the thread being written. */
interface ComposerPost { id: string; text: string; media: Media[]; labels: string[]; gif: Gif | null; gifAlt: string }
const newPost = (): ComposerPost => ({ id: uid(), text: '', media: [], labels: [], gif: null, gifAlt: '' });
const isEmpty = (p: ComposerPost) => !p.text.trim() && p.media.length === 0 && !p.gif;

/** Who can reply / quote (Bluesky's threadgate + postgate). */
interface Interaction { mode: 'anyone' | 'nobody' | 'custom'; followers: boolean; following: boolean; mentions: boolean; lists: string[]; quotes: boolean }
const ANYONE: Interaction = { mode: 'anyone', followers: false, following: false, mentions: false, lists: [], quotes: true };
const interactionFromRules = (d: { allow?: { $type: string; list?: string }[]; quotes: boolean }): Interaction => {
    if (!d.allow) return { ...ANYONE, quotes: d.quotes };
    if (d.allow.length === 0) return { ...ANYONE, mode: 'nobody', quotes: d.quotes };
    const has = (t: string) => d.allow!.some((r) => r.$type.endsWith(t));
    return {
        mode: 'custom', followers: has('#followerRule'), following: has('#followingRule'), mentions: has('#mentionRule'),
        lists: d.allow.filter((r) => r.$type.endsWith('#listRule') && r.list).map((r) => r.list!), quotes: d.quotes,
    };
};
const rulesOf = (i: Interaction): { $type: string; list?: string }[] | undefined => {
    if (i.mode === 'anyone') return undefined;
    if (i.mode === 'nobody') return [];
    return [
        ...(i.followers ? [{ $type: 'app.bsky.feed.threadgate#followerRule' }] : []),
        ...(i.following ? [{ $type: 'app.bsky.feed.threadgate#followingRule' }] : []),
        ...(i.mentions ? [{ $type: 'app.bsky.feed.threadgate#mentionRule' }] : []),
        ...i.lists.map((list) => ({ $type: 'app.bsky.feed.threadgate#listRule', list })),
    ];
};
const interactionLabel = (i: Interaction) =>
    i.mode === 'anyone' ? (i.quotes ? 'Anyone can interact' : 'Anyone can reply')
        : i.mode === 'nobody' ? 'Nobody can reply' : 'Some people can reply';

/** A picture/video of a draft, shown from its saved file. */
const DraftThumb: React.FC<{ file?: File; gif?: Gif | null }> = ({ file, gif }) => {
    const [url, setUrl] = useState('');
    useEffect(() => {
        if (!file) return;
        const u = URL.createObjectURL(file);
        setUrl(u);
        return () => URL.revokeObjectURL(u);
    }, [file]);
    if (gif) return <img src={gif.preview} alt="" className="w-11 h-11 rounded-lg object-cover flex-shrink-0 bg-zinc-800" />;
    if (!file) return <span className="w-11 h-11 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500 flex-shrink-0"><Icons.AlignLeft size={16} /></span>;
    return isVideo(file)
        ? <video src={url} muted className="w-11 h-11 rounded-lg object-cover flex-shrink-0 bg-zinc-800" />
        : <img src={url} alt="" className="w-11 h-11 rounded-lg object-cover flex-shrink-0 bg-zinc-800" />;
};
const draftDate = (t: number) => {
    const d = new Date(t), now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
};

/** A small chip over a picture (ALT, crop, remove). */
const chip = 'h-7 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white flex items-center justify-center';

type PanelId = '' | 'interaction' | 'labels' | 'language' | 'drafts' | 'alt' | 'gif' | 'camera' | 'confirm';

/** The header buttons' common shape: Post's pill (32 px tall, 14 px bold). */
const HEADER_PILL = 'h-8 px-4 rounded-full text-[14px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-95';

const CreatePostModal: React.FC<CreatePostModalProps> = ({ isOpen, onClose, currentUser, quotedPost, initialText = '' }) => {
    const [posts, setPosts] = useState<ComposerPost[]>(() => [newPost()]);
    const [active, setActive] = useState(0);
    const [isPosting, setIsPosting] = useState(false);
    const [postError, setPostError] = useState('');
    const [isEmojiDrawerOpen, setIsEmojiDrawerOpen] = useState(false);
    const [langs, setLangs] = useState<string[]>(defaultLangs);
    const [langSearch, setLangSearch] = useState('');
    const [drafts, setDrafts] = useState<Draft[]>([]);
    const [panel, setPanel] = useState<PanelId>('');
    const [altTarget, setAltTarget] = useState<string>(''); // a media id, or 'gif'
    const [altText, setAltText] = useState('');
    const [cropTarget, setCropTarget] = useState<string>('');
    const [interaction, setInteraction] = useState<Interaction>(ANYONE);
    const [interactionReady, setInteractionReady] = useState(false);
    const [saveAsDefault, setSaveAsDefault] = useState(false);
    const [myLists, setMyLists] = useState<LibraryList[] | null>(null);
    // The first screen (upload / record / take picture / skip to text), owner 2026-12-15.
    const [showStart, setShowStart] = useState(false);
    // How long each video is (seconds), read from the video itself.
    const [durations, setDurations] = useState<Record<string, number>>({});
    // The draft question pops in and out (mounted while it animates).
    const [confirmMounted, setConfirmMounted] = useState(false);
    const [confirmVisible, setConfirmVisible] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const urlsRef = useRef<Set<string>>(new Set());

    // Animation States
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const keyboard = useKeyboardInset(isOpen);

    const panelSetter = (id: PanelId) => (open: boolean) => setPanel((p) => (open ? id : p === id ? '' : p));
    useBackOverlay('createPostSettings', isOpen && panel === 'interaction', panelSetter('interaction'));
    useBackOverlay('createPostConfirm', isOpen && panel === 'confirm', panelSetter('confirm'), { transient: true });
    useBackOverlay('createPostEmoji', isOpen && isEmojiDrawerOpen, setIsEmojiDrawerOpen);
    useBackOverlay('createPostLabels', isOpen && panel === 'labels', panelSetter('labels'));
    useBackOverlay('createPostLanguage', isOpen && panel === 'language', panelSetter('language'));
    useBackOverlay('createPostDrafts', isOpen && panel === 'drafts', panelSetter('drafts'));
    useBackOverlay('createPostAlt', isOpen && panel === 'alt', panelSetter('alt'));
    useBackOverlay('createPostGif', isOpen && panel === 'gif', panelSetter('gif'));
    useBackOverlay('createPostCamera', isOpen && panel === 'camera', panelSetter('camera'));
    useBackOverlay('createPostCrop', isOpen && !!cropTarget, (open) => { if (!open) setCropTarget(''); });

    const user = currentUser || signedInUser();
    const cur = posts[active] ?? posts[0];
    const updateCur = (change: (p: ComposerPost) => Partial<ComposerPost>) =>
        setPosts((ps) => ps.map((p, i) => (i === active ? { ...p, ...change(p) } : p)));

    // Preview addresses: made when a file is added, freed when it goes.
    const mediaOf = (file: File, alt = ''): Media => {
        const url = URL.createObjectURL(file);
        urlsRef.current.add(url);
        return { id: uid(), file, url, alt };
    };
    const freeMedia = (list: Media[]) => list.forEach((m) => { URL.revokeObjectURL(m.url); urlsRef.current.delete(m.url); });
    useEffect(() => () => { urlsRef.current.forEach((u) => URL.revokeObjectURL(u)); urlsRef.current.clear(); }, []);

    // The text box grows with the text (and fills the free room, see its flex).
    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        // Measured without growing (flex off), else the grown size would stick.
        el.style.flex = 'none';
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
        el.style.flex = '';
    }, [cur?.text, isRendered, active, cur?.media.length, !!cur?.gif, posts.length, showStart]);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsExpanded(false);
            setIsRendered(true);
            // Who can interact starts from the account's defaults (Settings → Posting).
            if (!interactionReady) {
                getPostInteractionDefaults()
                    .then((d) => { setInteraction(interactionFromRules(d)); setInteractionReady(true); })
                    .catch(() => undefined);
            }
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => {
                setIsRendered(false);
                setPanel('');
                setCropTarget('');
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);

    const hasContent = posts.some((p) => !isEmpty(p));

    useEffect(() => {
        if (panel === 'confirm') {
            setConfirmMounted(true);
            const f = requestAnimationFrame(() => requestAnimationFrame(() => setConfirmVisible(true)));
            return () => cancelAnimationFrame(f);
        }
        setConfirmVisible(false);
        const t = setTimeout(() => setConfirmMounted(false), 200);
        return () => clearTimeout(t);
    }, [panel === 'confirm']);

    // A new post starts on the first screen; a quote, or a post still being written, goes straight to the composer.
    useEffect(() => { if (isOpen) setShowStart(!quotedPost && !hasContent && !initialText); }, [isOpen]);
    // "Post with #hashtag" (owner 2026-12-25): straight to the composer with it written, after what was there.
    useEffect(() => {
        if (!isOpen || !initialText) return;
        setPosts((ps) => ps.map((p, i) => (i !== active || p.text.split(/\s+/).includes(initialText) ? p
            : { ...p, text: `${p.text.trim() ? `${p.text.trimEnd()} ` : ''}${initialText} ` })));
    }, [isOpen, initialText]);
    // Media picked (or a draft loaded) from the first screen: on to the composer, with it already in.
    useEffect(() => { if (showStart && hasContent) setShowStart(false); }, [hasContent]);
    // Straight to the composer, at its usual half height and without the keyboard (owner 2026-12-15).
    const skipToText = () => setShowStart(false);
    const readDuration = (id: string, seconds: number) => {
        if (!Number.isFinite(seconds) || durations[id] === seconds) return;
        setDurations((d) => ({ ...d, [id]: seconds }));
        if (seconds > MAX_VIDEO_SECONDS) notify("This video is too long: Bluesky takes videos up to 3 minutes", 'CircleAlert');
    };

    const handleCancel = () => {
        if (panel) { setPanel(''); return; }
        if (hasContent) setPanel('confirm');
        else onClose();
    };

    const clearAll = () => {
        posts.forEach((p) => freeMedia(p.media));
        setPosts([newPost()]);
        setActive(0);
        setPostError('');
    };

    const handleDiscard = () => {
        clearAll();
        setPanel('');
        onClose();
    };

    /** Everything written so far, as a draft (the thread's posts in order). */
    const currentDraft = (): Omit<Draft, 'id' | 'savedAt'> => ({
        posts: posts.filter((p) => !isEmpty(p)).map((p): DraftPost => ({
            text: p.text, files: p.media.map((m) => m.file), alts: p.media.map((m) => m.alt), labels: p.labels, gif: p.gif, gifAlt: p.gifAlt,
        })),
        langs,
    });

    const handleSaveDraft = async () => {
        try {
            await saveDraft(currentDraft());
        } catch (e) {
            console.error('Saving the draft failed', e);
            setPostError('The draft could not be saved.');
            setPanel('');
            return; // keep everything on screen
        }
        clearAll();
        setPanel('');
        onClose();
    };

    const openDrafts = async () => {
        setDrafts(await readDrafts());
        setPanel('drafts');
    };

    const loadDraft = async (draft: Draft) => {
        // What is on screen now is not lost: it becomes a draft itself.
        if (hasContent) await saveDraft(currentDraft()).catch(() => undefined);
        await deleteDraft(draft.id).catch(() => undefined);
        posts.forEach((p) => freeMedia(p.media));
        const loaded = (draft.posts.length ? draft.posts : [{ text: '', files: [], labels: [] }]).map((d): ComposerPost => ({
            id: uid(), text: d.text, labels: d.labels ?? [], gif: d.gif ?? null, gifAlt: d.gifAlt ?? '',
            media: d.files.map((f, i) => mediaOf(f, d.alts?.[i] ?? '')),
        }));
        setPosts(loaded);
        setActive(loaded.length - 1);
        if (draft.langs?.length) setLangs(draft.langs);
        setPanel('');
    };

    const removeDraft = async (id: string) => {
        await deleteDraft(id).catch(() => undefined);
        setDrafts(await readDrafts());
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement> | File | File[]) => {
        const picked = e instanceof File ? [e] : Array.isArray(e) ? e : e.target.files ? Array.from(e.target.files) as File[] : [];
        if (fileInputRef.current) fileInputRef.current.value = ''; // the same file can be picked again
        if (!picked.length) return;
        const video = picked.find((f) => isVideo(f));
        updateCur((p) => {
            // One video, or up to 4 pictures (Bluesky's rule).
            if (video) { freeMedia(p.media); return { media: [mediaOf(video)], gif: null }; }
            const kept = p.media.filter((m) => !isVideo(m.file));
            freeMedia(p.media.filter((m) => isVideo(m.file)));
            const room = Math.max(0, 4 - kept.length);
            return { media: [...kept, ...picked.slice(0, room).map((f) => mediaOf(f))], gif: null };
        });
        setIsExpanded(true); // room for the media
    };

    /** The app's own camera, where Photo and Video change in place (owner 2027-01-01). A phone's page without https can't
     *  use it: the phone's own camera then. */
    const openCamera = () => {
        (document.activeElement as HTMLElement | null)?.blur(); // the keyboard goes away
        if (!isDesktop() && !navigator.mediaDevices?.getUserMedia) cameraInputRef.current?.click();
        else setPanel('camera');
    };

    const removeMedia = (id: string) => updateCur((p) => {
        freeMedia(p.media.filter((m) => m.id === id));
        const media = p.media.filter((m) => m.id !== id);
        // Labels are for media: none left once the media is gone.
        return { media, labels: media.length || p.gif ? p.labels : [] };
    });

    const pickGif = (gif: Gif) => {
        updateCur((p) => { freeMedia(p.media); return { gif, gifAlt: gif.title, media: [] }; });
        setPanel('');
        setIsExpanded(true);
    };

    const openAlt = (target: string) => {
        setAltTarget(target);
        setAltText(target === 'gif' ? cur.gifAlt : cur.media.find((m) => m.id === target)?.alt ?? '');
        setPanel('alt');
    };
    const saveAlt = () => {
        const text = altText.trim();
        if (altTarget === 'gif') updateCur(() => ({ gifAlt: text }));
        else updateCur((p) => ({ media: p.media.map((m) => (m.id === altTarget ? { ...m, alt: text } : m)) }));
        setPanel('');
    };

    const finishCrop = (file: File) => {
        const id = cropTarget;
        updateCur((p) => ({
            media: p.media.map((m) => {
                if (m.id !== id) return m;
                freeMedia([m]);
                return { ...mediaOf(file, m.alt), id: m.id };
            }),
        }));
        setCropTarget('');
    };

    const handlePost = async () => {
        const toPost = posts.filter((p) => !isEmpty(p));
        if (!toPost.length && !quotedPost) return;
        setIsPosting(true);
        setPostError('');
        let sent = 0;
        try {
            const queue = toPost.length ? toPost : [newPost()];
            let rootRef = quotedPost ? { uri: quotedPost.uri, cid: quotedPost.cid } : undefined;
            let parentRef = rootRef;
            for (let i = 0; i < queue.length; i++) {
                const p = queue[i];
                const quoteRef = i === 0 && quotedPost ? { uri: quotedPost.uri, cid: quotedPost.cid } : undefined;
                const replyRef = i > 0 && rootRef && parentRef ? { root: rootRef, parent: parentRef } : undefined;
                const video = p.media.find((m) => isVideo(m.file));
                const images = p.media.filter((m) => !isVideo(m.file));
                const res = await createPost(
                    p.text, undefined, replyRef, quoteRef,
                    video ? undefined : images.map((m) => m.file),
                    video ? { video: { file: video.file, alt: video.alt || undefined } } : { alts: images.map((m) => m.alt) },
                    {
                        langs,
                        labels: p.media.length || p.gif ? p.labels : [],
                        external: p.gif ? { uri: gifLink(p.gif), title: p.gif.title, description: p.gifAlt ? `Alt: ${p.gifAlt}` : '', thumbUrl: p.gif.still } : undefined,
                        interaction: i === 0 && interactionReady ? { allow: rulesOf(interaction), quotes: interaction.quotes } : undefined,
                    },
                );
                if (!res) throw new Error('Failed to post part of the thread');
                if (i === 0) rootRef = { uri: res.uri, cid: res.cid };
                parentRef = { uri: res.uri, cid: res.cid };
                sent++;
            }
            if (saveAsDefault && interactionReady) {
                await savePostInteractionDefaults(rulesOf(interaction), interaction.quotes).catch((e) => console.error('Saving the defaults failed', e));
            }
            rememberLangs(langs);
            clearAll();
            onClose();
        } catch (e) {
            console.error('Post failed', e);
            setPostError((e as ErrorLike)?.message || 'The post could not be sent. Try again.');
            // The posts already sent leave the composer; the rest stay to try again.
            if (sent > 0) {
                const sentIds = new Set(toPost.slice(0, sent).map((p) => p.id));
                const rest = posts.filter((p) => !sentIds.has(p.id));
                posts.filter((p) => sentIds.has(p.id)).forEach((p) => freeMedia(p.media));
                setPosts(rest.length ? rest : [newPost()]);
                setActive(0);
            }
        } finally {
            setIsPosting(false);
        }
    };

    const canAddThread = !isEmpty(cur);
    const handleAddThread = () => {
        if (!canAddThread) return;
        setPosts((ps) => [...ps.slice(0, active + 1), newPost(), ...ps.slice(active + 1)]);
        setActive(active + 1);
        setIsExpanded(true);
        requestAnimationFrame(() => textareaRef.current?.focus());
    };
    const editPost = (i: number) => {
        setActive(i);
        requestAnimationFrame(() => textareaRef.current?.focus());
    };
    const deletePost = (i: number) => {
        freeMedia(posts[i].media);
        setPosts((ps) => ps.filter((_, j) => j !== i));
        setActive((a) => (i < a ? a - 1 : i === a ? Math.max(0, i - 1) : a));
    };

    // Drag the top bar: up = full height, down = smaller again, or close.
    const dragRef = useRef<number | null>(null);
    const onHeaderTouchStart = (e: React.TouchEvent) => { dragRef.current = e.touches[0].clientY; };
    const onHeaderTouchEnd = (e: React.TouchEvent) => {
        const start = dragRef.current;
        dragRef.current = null;
        if (start === null) return;
        const dy = e.changedTouches[0].clientY - start;
        if (dy < -30) setIsExpanded(true);
        else if (dy > 30) {
            if (isExpanded) setIsExpanded(false);
            else handleCancel();
        }
    };

    const chars = graphemes(cur.text);
    const remainingChars = MAX_CHARS - chars.length;
    const isOverLimit = remainingChars < 0;
    const isApproachingLimit = remainingChars <= 20 && remainingChars >= 0;
    const progress = Math.min(chars.length / MAX_CHARS, 1);
    const anyOverLimit = posts.some((p) => graphemes(p.text).length > MAX_CHARS);
    const ringColor = isOverLimit ? '#ef4444' : isApproachingLimit ? '#f59e0b' : '#60a5fa';

    const toggleAdult = (val: string) => updateCur((p) => {
        const rest = p.labels.filter((v) => !ADULT_LABELS.some((l) => l.val === v));
        return { labels: p.labels.includes(val) ? rest : [...rest, val] };
    });
    const toggleGraphic = () => updateCur((p) => ({ labels: p.labels.includes(GRAPHIC_LABEL.val) ? p.labels.filter((v) => v !== GRAPHIC_LABEL.val) : [...p.labels, GRAPHIC_LABEL.val] }));
    const toggleLang = (code: string) => setLangs((prev) => {
        if (prev.includes(code)) return prev.length > 1 ? prev.filter((c) => c !== code) : prev;
        return prev.length >= MAX_LANGS ? prev : [...prev, code];
    });
    const changeInteraction = (change: Partial<Interaction>) => {
        setInteractionReady(true);
        setInteraction((i) => {
            const next = { ...i, ...change };
            // Ticking a group means "only these"; unticking all of them means anyone again.
            if (change.mode === undefined && ('followers' in change || 'following' in change || 'mentions' in change || 'lists' in change)) {
                next.mode = next.followers || next.following || next.mentions || next.lists.length ? 'custom' : 'anyone';
            }
            if (change.mode === 'anyone' || change.mode === 'nobody') Object.assign(next, { followers: false, following: false, mentions: false, lists: [] });
            return next;
        });
    };
    const openInteraction = () => {
        setPanel('interaction');
        if (myLists === null) getMyLists().then(setMyLists).catch(() => setMyLists([]));
    };

    // Big screens: a column beside the page (docs/specs/desktop.md); its place is CSS (`[data-side-panel]`, src/index.css).
    const side = useSideMode('composer');
    // Beside the page a post can be quoted while it is on its first screen.
    useEffect(() => { if (isOpen && quotedPost) setShowStart(false); }, [quotedPost]);

    if (!isRendered) return null;

    const avatar = (dim = false) => <img src={user.avatarUrl} className={`w-10 h-10 rounded-full border border-white/20 object-cover flex-shrink-0 bg-zinc-800 ${dim ? 'opacity-60' : ''}`} alt="" />;
    const curHasMedia = cur.media.length > 0 || !!cur.gif;
    const attachments = curHasMedia || (!!quotedPost && active === 0);
    const sheetMax = 'calc(100% - 52px - var(--bar-room))';
    const sheetHeight = isExpanded || keyboard > 0 ? sheetMax : `min(max(50%, 360px), ${sheetMax})`;

    const recentLangs = Array.from(new Set([...langs, ...readRecentLangs()])).filter((c) => LANGUAGES.some((l) => l.code === c));
    const langMatches = (l: { code: string; name: string }) => !langSearch || `${l.name} ${l.code}`.toLowerCase().includes(langSearch.toLowerCase());
    const langRow = (l: { code: string; name: string }) => {
        const on = langs.includes(l.code);
        const full = !on && langs.length >= MAX_LANGS;
        return (
            <button key={l.code} role="checkbox" aria-checked={on} aria-label={l.name} disabled={full} onClick={() => toggleLang(l.code)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-left ${full ? 'opacity-40' : ''}`}>
                <span><span className="text-[13px] font-bold text-white">{l.name}</span> <span className="text-[11px] text-zinc-500 uppercase">{l.code}</span></span>
                {on
                    ? <span className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center"><Icons.Check size={12} strokeWidth={3} className="text-white" /></span>
                    : <span className="w-5 h-5 rounded-full border-2 border-zinc-600" />}
            </button>
        );
    };
    const option = (key: string, name: string, desc: string | undefined, on: boolean, onClick: () => void, role: 'radio' | 'checkbox', color = 'orange') => (
        <button key={key} role={role} aria-checked={on} aria-label={name} onClick={onClick} className="w-full flex items-center gap-3 px-3 py-2.5 text-left">
            <span className={`w-5 h-5 ${role === 'radio' ? 'rounded-full' : 'rounded-md'} border-2 ${on ? (color === 'orange' ? 'border-orange-400' : 'border-blue-400 bg-blue-500') : 'border-zinc-600'} flex items-center justify-center flex-shrink-0`}>
                {on && (role === 'radio' ? <span className={`w-2.5 h-2.5 rounded-full ${color === 'orange' ? 'bg-orange-400' : 'bg-white'}`} /> : <Icons.Check size={12} strokeWidth={3} className={color === 'orange' ? 'text-orange-400' : 'text-white'} />)}
            </span>
            <span className="min-w-0"><span className="block text-[13px] font-bold text-white truncate">{name}</span>{desc && <span className="block text-[11px] text-zinc-500 leading-tight">{desc}</span>}</span>
        </button>
    );
    const altMedia = altTarget === 'gif' ? null : cur.media.find((m) => m.id === altTarget);
    const cropMedia = cur.media.find((m) => m.id === cropTarget);

    /** The quoted post, under the first post. */
    const quoteCard = quotedPost && (
        <div className="mt-2 mb-1 bg-[#1a1a1a] border border-white/10 rounded-xl p-3 flex gap-3 relative overflow-hidden cursor-default flex-shrink-0">
            <img src={quotedPost.author.avatarUrl} className="w-9 h-9 rounded-lg object-cover bg-gray-800 flex-shrink-0" alt="" />
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[12.5px] font-bold text-white truncate">{quotedPost.author.displayName}</span>
                    <span className="text-[11px] text-gray-500 truncate">@{quotedPost.author.handle.split('.')[0]}</span>
                </div>
                <p className="text-[12.5px] text-gray-300 leading-snug line-clamp-2">{quotedPost.text}</p>
            </div>
            {quotedPost.imageUrl && <img src={quotedPost.imageUrl} className="w-11 h-11 rounded-lg object-cover bg-gray-800" alt="" />}
        </div>
    );

    return (
        <div data-side-panel={side ? 'composer' : undefined} className="sheet-place absolute inset-0 z-[150] flex flex-col justify-end items-center pointer-events-none" style={{ paddingBottom: keyboard }}>
            {/* Backdrop */}
            <div
                data-sheet-backdrop
                className={`absolute inset-0 bg-black/20 backdrop-blur-[2px] pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={handleCancel}
            />

            {/* Bottom Sheet - Apple Liquid Glass Style */}
            <div
                data-composer
                data-side-sheet
                className={`sheet w-full md:max-w-md bg-zinc-900/50 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/20 shadow-[0_-10px_40px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.15)] pointer-events-auto relative flex flex-col transform transition-[transform,height] duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${isAnimating ? 'translate-y-0' : 'translate-y-full'} overflow-hidden`}
                style={{ height: sheetHeight, paddingBottom: showStart || keyboard ? 0 : 'var(--sab)' }}
            >
                <DropArea onFiles={handleFileSelect} />
                {showStart ? (
                    <StartScreen pill={HEADER_PILL} onCancel={handleCancel} onDrafts={openDrafts} onPick={handleFileSelect} onSkip={skipToText} />
                ) : <>
                {/* Header: the thin grabber line sits in its top padding. Always visible. */}
                <div
                    className="relative flex justify-between items-center px-5 py-4 border-b border-white/10 touch-none flex-shrink-0"
                    onTouchStart={onHeaderTouchStart}
                    onTouchEnd={onHeaderTouchEnd}
                    data-composer-header
                >
                    <button
                        onClick={() => setIsExpanded(!isExpanded)}
                        aria-label={isExpanded ? 'Make smaller' : 'Full screen'}
                        className="sheet-grip absolute top-0 left-1/2 -translate-x-1/2 w-16 h-4 flex justify-center pt-1.5"
                        data-composer-grabber
                    >
                        <span className="sheet-grip w-9 h-1 rounded-full bg-white/25" />
                    </button>
                    {/* The three header buttons share one pill shape (owner 2026-12-13, docs/history/design/composer/options-4.png "B"):
                        Cancel tinted red, Drafts tinted white, Post solid white; no icons. Same 32 px height; Post has
                        no glow and the tinted ones a clear border, so they also look the same size (owner 2026-12-13). */}
                    <button onClick={handleCancel} className={`${HEADER_PILL} bg-red-500/15 border border-red-400/60 text-red-300 hover:bg-red-500/25`} data-cancel-button>Cancel</button>
                    <SideModeButton id="composer" className="ml-2 mr-auto" />
                    <div className="flex items-center gap-2">
                        <button
                            onClick={openDrafts}
                            className={`${HEADER_PILL} bg-white/10 border border-white/30 text-white hover:bg-white/15`}
                            data-drafts-button
                        >
                            Drafts
                        </button>
                        <button
                            onClick={handlePost}
                            disabled={isPosting || anyOverLimit}
                            className={`${HEADER_PILL} border border-white bg-white text-black hover:bg-gray-200 disabled:opacity-50 disabled:active:scale-100`}
                            data-post-button
                        >
                            {isPosting && <Icons.Loader2 size={14} className="animate-spin" />}
                            {isPosting ? 'Posting...' : posts.length > 1 ? 'Post all' : 'Post'}
                        </button>
                    </div>
                </div>

                {postError && <div className="mx-5 mt-2 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-[12px] flex-shrink-0" role="alert">{postError}</div>}

                {/* The posts: the only part that scrolls. */}
                <div className="flex-1 min-h-0 px-5 pt-4 pb-3 overflow-y-auto no-scrollbar relative flex flex-col" data-composer-body>
                    {posts.map((p, i) => i === active ? (
                        /* The post being written: its text box takes all the free room. */
                        <div key={p.id} className={`flex gap-3 min-h-[96px] ${i === posts.length - 1 ? 'flex-[1_0_auto]' : 'flex-none'}`} data-thread-post data-active>
                            <div className="flex flex-col items-center pt-0.5">
                                {avatar()}
                                <div className="w-0.5 flex-1 bg-white/15 rounded-full mt-1.5 min-h-[12px]" />
                            </div>
                            <div className="flex-1 min-w-0 flex flex-col relative">
                                {posts.length > 1 && (
                                    <button onClick={() => deletePost(i)} aria-label="Delete this post" className="absolute -top-0.5 -right-1 z-20 w-7 h-7 rounded-full flex items-center justify-center text-white/50 hover:text-white" data-delete-post>
                                        <Icons.X size={15} />
                                    </button>
                                )}
                                <div className={`relative flex flex-col ${attachments || i < posts.length - 1 ? 'flex-none' : 'flex-[1_0_auto]'}`}>
                                    {/* Highlight of the text over the limit */}
                                    <div className="absolute inset-0 w-full pointer-events-none text-[16px] leading-[1.5] whitespace-pre-wrap break-words font-sans pt-2 pr-6" aria-hidden>
                                        {isOverLimit
                                            ? <><span className="text-transparent">{chars.slice(0, MAX_CHARS).join('')}</span><span className="bg-red-500/20 text-red-500 rounded px-0.5 box-decoration-clone">{chars.slice(MAX_CHARS).join('')}</span></>
                                            : <span className="text-transparent">{p.text}</span>}
                                    </div>
                                    <textarea
                                        ref={textareaRef}
                                        value={p.text}
                                        onChange={(e) => { const v = e.target.value; updateCur(() => ({ text: v })); }}
                                        placeholder={i === 0 ? (quotedPost ? 'Add a comment...' : "What's happening?") : 'Add another post'}
                                        className="w-full flex-[1_0_auto] min-h-[52px] pt-2 pr-6 bg-transparent text-white caret-white text-[16px] leading-[1.5] placeholder-white/30 resize-none focus:outline-none overflow-hidden relative z-10"
                                        style={{ backgroundColor: 'transparent' }}
                                        data-composer-text
                                    />
                                </div>

                                {i === 0 && quoteCard}

                                {/* Pictures / video, each with +ALT, crop (pictures) and remove */}
                                {p.media.length > 0 && (
                                    <div className={`mt-2 grid gap-1.5 flex-shrink-0 ${p.media.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`} data-composer-media>
                                        {p.media.map((m) => (
                                            <div key={m.id} className="relative rounded-2xl overflow-hidden border border-white/10 bg-zinc-800" style={{ height: p.media.length > 1 ? 130 : 200 }} data-media-tile>
                                                {isVideo(m.file)
                                                    ? <video src={m.url} muted playsInline className="w-full h-full object-cover" onLoadedMetadata={(e) => readDuration(m.id, e.currentTarget.duration)} />
                                                    : <img src={m.url} className="w-full h-full object-cover" alt={m.alt} />}
                                                <button onClick={() => openAlt(m.id)} aria-label={m.alt ? 'Edit ALT text' : 'Add ALT text'} data-alt-button
                                                    className={`absolute top-1.5 left-1.5 ${chip} px-2 gap-1 text-[10.5px] font-black ${m.alt ? 'text-emerald-300' : ''}`}>
                                                    {m.alt ? <Icons.Check size={11} strokeWidth={3} /> : <Icons.Plus size={11} strokeWidth={3} />}ALT
                                                </button>
                                                <span className="absolute top-1.5 right-1.5 flex gap-1">
                                                    {!isVideo(m.file) && (
                                                        <button onClick={() => setCropTarget(m.id)} aria-label="Edit image" data-crop-button className={`${chip} w-7`}><Icons.Crop size={13} /></button>
                                                    )}
                                                    <button onClick={() => removeMedia(m.id)} aria-label="Remove" data-remove-media className={`${chip} w-7`}><Icons.X size={13} strokeWidth={2.5} /></button>
                                                </span>
                                                {/* How long the video is; red over Bluesky's 3 minutes (owner 2026-12-15). */}
                                                {isVideo(m.file) && durations[m.id] !== undefined && (
                                                    <span data-video-length={durations[m.id] > MAX_VIDEO_SECONDS ? 'over' : 'ok'}
                                                        className={`absolute bottom-1.5 right-1.5 h-6 px-2 rounded-md backdrop-blur-md text-white text-[11px] font-bold tabular-nums flex items-center gap-1 ${durations[m.id] > MAX_VIDEO_SECONDS ? 'bg-red-500/85' : 'bg-black/60'}`}>
                                                        <Icons.Play size={10} strokeWidth={2.5} className="fill-white" />{videoLength(durations[m.id])}
                                                    </span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* A GIF */}
                                {p.gif && (
                                    <div className="mt-2 relative rounded-2xl overflow-hidden border border-white/10 bg-zinc-800 flex-shrink-0 self-start max-w-full" style={{ width: Math.min(260, 200 * p.gif.width / p.gif.height), aspectRatio: `${p.gif.width} / ${p.gif.height}` }} data-composer-gif>
                                        <img src={p.gif.preview} className="w-full h-full object-cover" alt={p.gifAlt} />
                                        <button onClick={() => openAlt('gif')} aria-label={p.gifAlt ? 'Edit ALT text' : 'Add ALT text'} data-alt-button
                                            className={`absolute top-1.5 left-1.5 ${chip} px-2 gap-1 text-[10.5px] font-black ${p.gifAlt ? 'text-emerald-300' : ''}`}>
                                            {p.gifAlt ? <Icons.Check size={11} strokeWidth={3} /> : <Icons.Plus size={11} strokeWidth={3} />}ALT
                                        </button>
                                        <button onClick={() => updateCur(() => ({ gif: null, gifAlt: '', labels: [] }))} aria-label="Remove" className={`absolute top-1.5 right-1.5 ${chip} w-7`}><Icons.X size={13} strokeWidth={2.5} /></button>
                                    </div>
                                )}

                                {/* With media under the text, the free room below still writes when tapped. */}
                                {attachments && i === posts.length - 1 && <div className="flex-1 min-h-[16px] cursor-text" onClick={() => textareaRef.current?.focus()} />}
                                {i < posts.length - 1 && <div className="h-4" />}
                            </div>
                        </div>
                    ) : (
                        /* Another post of the thread: tap to edit it again, ✕ to delete it. */
                        <div key={p.id} className="flex gap-3 flex-shrink-0" data-thread-post>
                            <div className="flex flex-col items-center pt-0.5">
                                {avatar(true)}
                                <div className="w-0.5 flex-1 bg-white/15 rounded-full my-1.5 min-h-[12px]" />
                            </div>
                            <div className="flex-1 min-w-0 relative pb-4">
                                <button onClick={() => editPost(i)} aria-label={`Edit post ${i + 1}`} className="w-full text-left pr-7" data-edit-post>
                                    <p className={`text-[15px] leading-[1.45] whitespace-pre-wrap break-words pt-2 ${p.text ? 'text-white/65' : 'text-white/30'} ${graphemes(p.text).length > MAX_CHARS ? 'text-red-300/80' : ''}`}>{p.text || 'Empty post'}</p>
                                    {(p.media.length > 0 || p.gif) && (
                                        <div className="flex gap-1.5 mt-2 opacity-80">
                                            {p.gif ? <img src={p.gif.preview} alt="" className="h-14 rounded-lg object-cover" />
                                                : p.media.map((m) => isVideo(m.file)
                                                    ? <video key={m.id} src={m.url} muted className="w-14 h-14 rounded-lg object-cover bg-zinc-800" />
                                                    : <img key={m.id} src={m.url} alt="" className="w-14 h-14 rounded-lg object-cover bg-zinc-800" />)}
                                        </div>
                                    )}
                                </button>
                                {i === 0 && quoteCard}
                                <button onClick={() => deletePost(i)} aria-label={`Delete post ${i + 1}`} className="absolute -top-0.5 -right-1 w-7 h-7 rounded-full flex items-center justify-center text-white/45 hover:text-white" data-delete-post>
                                    <Icons.X size={15} />
                                </button>
                            </div>
                        </div>
                    ))}

                    {/* Editing an earlier post: the free room goes under the thread. */}
                    {active < posts.length - 1 && <div className="flex-1 order-last" />}
                    {/* Thread "+": the line ends in it, under the picture */}
                    <div className="flex flex-shrink-0">
                        <button
                            onClick={handleAddThread}
                            disabled={!canAddThread}
                            aria-label="Add to thread"
                            data-add-thread
                            className="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white/85 transition-all active:scale-90 disabled:opacity-40"
                        >
                            <Icons.Plus size={20} strokeWidth={2.5} />
                        </button>
                    </div>
                </div>

                <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,video/*" onChange={handleFileSelect} data-composer-file />
                <input type="file" ref={cameraInputRef} className="hidden" accept="image/*,video/*" capture="environment" onChange={(e) => { handleFileSelect(e); e.target.value = ''; }} />

                {/* Tools: media, GIF, emoji · language, characters left. Always visible. */}
                <div className="flex items-center gap-1 px-4 h-[50px] border-t border-white/10 flex-shrink-0">
                    <button onClick={() => fileInputRef.current?.click()} aria-label="Add pictures or a video" disabled={cur.media.length >= 4 || cur.media.some((m) => isVideo(m.file))}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-blue-400 hover:bg-blue-500/10 transition-colors disabled:opacity-40"><Icons.ImagePlay size={22} /></button>
                    <button onClick={openCamera} aria-label="Take a photo or video" disabled={cur.media.length >= 4 || cur.media.some((m) => isVideo(m.file))} data-camera-button
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-blue-400 hover:bg-blue-500/10 transition-colors disabled:opacity-40"><Icons.Camera size={22} /></button>
                    <button onClick={() => setPanel('gif')} aria-label="GIF" disabled={cur.media.length > 0} data-gif-button
                        className="h-9 px-1.5 rounded-xl flex items-center justify-center hover:bg-emerald-500/10 transition-colors disabled:opacity-40">
                        <span className="text-[10.5px] font-black border-2 border-emerald-400 text-emerald-400 rounded-[5px] px-[3px] leading-[14px]">GIF</span>
                    </button>
                    <button onClick={() => setIsEmojiDrawerOpen(true)} aria-label="Emoji"
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${isEmojiDrawerOpen ? 'bg-yellow-500/20 text-yellow-300' : 'text-yellow-400 hover:bg-yellow-500/10'}`}><Icons.Smile size={22} /></button>
                    <span className="flex-1" />
                    <button onClick={() => { setLangSearch(''); setPanel('language'); }} aria-label="Post language" data-language-button
                        className="min-w-0 h-7 px-2.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300 flex items-center gap-1 whitespace-nowrap max-w-[130px]">
                        <Icons.Languages size={13} className="flex-shrink-0" /><span className="truncate">{languageName(langs[0])}{langs.length > 1 ? ` +${langs.length - 1}` : ''}</span>
                    </button>
                    <span className="ml-2 flex flex-shrink-0 items-center gap-1.5" data-char-count={remainingChars}>
                        <span className="text-[12px] font-bold tabular-nums min-w-[22px] text-right" style={{ color: isOverLimit || isApproachingLimit ? ringColor : '#a1a1aa' }} data-char-number>{remainingChars}</span>
                        <svg width="24" height="24" viewBox="0 0 24 24" aria-label={`${remainingChars} characters left`}>
                            <circle cx="12" cy="12" r="9.5" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="2.5" />
                            <circle cx="12" cy="12" r="9.5" fill="none" stroke={ringColor} strokeWidth="2.5" strokeLinecap="round"
                                strokeDasharray={`${59.7 * progress} 60`} transform="rotate(-90 12 12)" className="transition-[stroke-dasharray] duration-200" />
                        </svg>
                    </span>
                </div>

                {/* Who can interact · Labels (with media). Always visible. */}
                <div className="flex items-center justify-between gap-2 px-4 h-[50px] border-t border-white/5 bg-black/20 flex-shrink-0">
                    <button
                        onClick={openInteraction}
                        className="h-8 px-3 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[12px] font-bold flex items-center gap-1.5 whitespace-nowrap"
                        data-interaction-button
                    >
                        <Icons.Globe size={14} />{interactionLabel(interaction)}<Icons.ChevronRight size={13} />
                    </button>
                    {curHasMedia && (
                        <button
                            onClick={() => setPanel('labels')}
                            data-labels-button
                            className={`h-8 px-3 rounded-full border text-[12px] font-bold flex items-center gap-1.5 whitespace-nowrap min-w-0 ${cur.labels.length ? 'bg-orange-500/15 border-orange-400/40 text-orange-300' : 'bg-white/[0.06] border-white/10 text-zinc-300'}`}
                        >
                            <Icons.ShieldAlert size={14} className="flex-shrink-0" /><span className="truncate">{cur.labels.length ? cur.labels.map(labelName).join(' · ') : 'Labels'}</span>
                        </button>
                    )}
                </div>
                </>}

                {/* "Save this post as a draft?": a small card in the middle of the composer, which dims behind it
                    (owner 2026-12-15, docs/history/design/composer/draft-dialog.png "B", a little smaller and less see-through). */}
                {confirmMounted && (
                    <div className={`absolute inset-0 z-20 bg-black/60 backdrop-blur-[3px] flex items-center justify-center transition-opacity duration-200 ease-out ${confirmVisible ? 'opacity-100' : 'opacity-0'}`}
                        onClick={() => setPanel('')} data-composer-panel="confirm">
                        <div role="dialog" aria-label="Save this post as a draft?" onClick={(e) => e.stopPropagation()}
                            className={`w-[272px] max-w-[calc(100%-40px)] bg-zinc-900/90 backdrop-blur-3xl border border-red-400/25 rounded-3xl p-4 shadow-[0_20px_50px_rgba(0,0,0,0.55),0_0_30px_rgba(239,68,68,0.12)] transition-all duration-200 ease-[cubic-bezier(0.18,0.89,0.32,1.28)] ${confirmVisible ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 translate-y-2'}`}>
                            {/* The warning top left, a short text beside it (owner 2026-12-15: two lines, no lone words). */}
                            <div className="flex items-center gap-3 mb-3.5 text-left">
                                <div className="w-11 h-11 rounded-full bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400 flex-shrink-0"><Icons.TriangleAlert size={20} /></div>
                                <div className="min-w-0">
                                    <h3 className="text-[14px] font-bold text-white leading-snug">Save this post as draft?</h3>
                                    <p className="text-[11.5px] text-zinc-400 leading-snug [text-wrap:balance]">You can finish it later from Drafts.<br />Discard deletes it.</p>
                                </div>
                            </div>
                            <div data-draft-confirm>
                                <div className="flex gap-2">
                                    <button onClick={handleDiscard} className="flex-1 py-2.5 rounded-xl bg-red-500/90 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"><Icons.Trash2 size={14} />Discard</button>
                                    <button onClick={handleSaveDraft} className="flex-1 py-2.5 rounded-xl bg-white hover:bg-gray-200 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"><Icons.FileText size={14} />Save draft</button>
                                </div>
                                <button onClick={() => setPanel('')} className="w-full py-2.5 mt-1.5 rounded-xl text-zinc-300 hover:text-white text-xs font-bold">Keep editing</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Secondary drawers (the post menu's look, only as tall as needed) ── */}


            <SubDrawer id="interaction" isOpen={panel === 'interaction'} onClose={() => setPanel('')} title="Post interaction settings">
                <div className="px-3 overflow-y-auto no-scrollbar">
                    <GroupTitle>Who can reply</GroupTitle>
                    <div className="flex gap-2" role="radiogroup" aria-label="Who can reply">
                        {(['anyone', 'nobody'] as const).map((m) => {
                            const on = interaction.mode === m;
                            return (
                                <button key={m} role="radio" aria-checked={on} onClick={() => changeInteraction({ mode: m })}
                                    className={`flex-1 h-11 rounded-xl border flex items-center justify-center gap-2 text-[13px] font-bold ${on ? 'bg-blue-500/20 border-blue-400/60 text-white' : 'bg-white/5 border-white/5 text-zinc-400'}`}>
                                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${on ? 'border-blue-400' : 'border-zinc-600'}`}>{on && <span className="w-2 h-2 rounded-full bg-blue-400" />}</span>
                                    {m === 'anyone' ? 'Anyone' : 'Nobody'}
                                </button>
                            );
                        })}
                    </div>
                    <GroupTitle>Or combine these</GroupTitle>
                    <Group>
                        {option('followers', 'Your followers', undefined, interaction.followers, () => changeInteraction({ followers: !interaction.followers }), 'checkbox', 'blue')}
                        {option('following', 'People you follow', undefined, interaction.following, () => changeInteraction({ following: !interaction.following }), 'checkbox', 'blue')}
                        {option('mentions', 'People you mention', undefined, interaction.mentions, () => changeInteraction({ mentions: !interaction.mentions }), 'checkbox', 'blue')}
                    </Group>
                    <GroupTitle>From your lists</GroupTitle>
                    <Group>
                        {myLists === null ? <p className="px-3 py-3 text-[12px] text-zinc-500">Loading your lists…</p>
                            : myLists.length === 0 ? <p className="px-3 py-3 text-[12px] text-zinc-500">You have no lists.</p>
                                : <div className="max-h-[160px] overflow-y-auto no-scrollbar divide-y divide-white/5">
                                    {myLists.map((l) => option(l.uri, l.name, `${l.count} ${l.count === 1 ? 'account' : 'accounts'}`, interaction.lists.includes(l.uri),
                                        () => changeInteraction({ lists: interaction.lists.includes(l.uri) ? interaction.lists.filter((u) => u !== l.uri) : [...interaction.lists, l.uri] }), 'checkbox', 'blue'))}
                                </div>}
                    </Group>
                    <div className="mt-3 flex items-center justify-between px-3 h-12 rounded-xl bg-white/5 border border-white/5">
                        <span className="flex items-center gap-2 text-[13px] font-bold text-white"><Icons.Quote size={15} />Allow quote posts</span>
                        <button role="switch" aria-checked={interaction.quotes} aria-label="Allow quote posts" onClick={() => changeInteraction({ quotes: !interaction.quotes })}
                            className={`w-10 h-6 rounded-full relative transition-colors ${interaction.quotes ? 'bg-blue-500' : 'bg-zinc-600'}`}>
                            <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-[left] ${interaction.quotes ? 'left-5' : 'left-1'}`} />
                        </button>
                    </div>
                    <button role="checkbox" aria-checked={saveAsDefault} onClick={() => setSaveAsDefault(!saveAsDefault)} className="mt-3 flex items-center gap-2.5 px-1 text-[12.5px] text-zinc-300">
                        <span className={`w-[18px] h-[18px] rounded-md border-2 flex items-center justify-center ${saveAsDefault ? 'bg-blue-500 border-blue-500' : 'border-zinc-600'}`}>{saveAsDefault && <Icons.Check size={11} strokeWidth={3} className="text-white" />}</span>
                        Use these settings for my next posts
                    </button>
                    <button onClick={() => setPanel('')} className="mt-4 w-full h-12 rounded-xl bg-white text-black text-[14px] font-bold">Save</button>
                </div>
            </SubDrawer>

            <SubDrawer id="labels" isOpen={panel === 'labels'} onClose={() => setPanel('')} title="Add a content warning">
                <p className="px-4 text-[12.5px] text-zinc-400 leading-snug">Please add any content warning labels that are applicable for the media you are posting.</p>
                <div className="px-3">
                    <GroupTitle>Adult content</GroupTitle>
                    <Group>{ADULT_LABELS.map((l) => option(l.val, l.name, l.desc, cur.labels.includes(l.val), () => toggleAdult(l.val), 'radio'))}</Group>
                    <GroupTitle>Other</GroupTitle>
                    <Group>{option(GRAPHIC_LABEL.val, GRAPHIC_LABEL.name, GRAPHIC_LABEL.desc, cur.labels.includes(GRAPHIC_LABEL.val), toggleGraphic, 'checkbox')}</Group>
                    <div className="flex gap-2 pt-4">
                        <button onClick={() => updateCur(() => ({ labels: [] }))} className="flex-1 h-12 rounded-xl bg-white/5 border border-white/5 text-white text-[14px] font-bold">Clear</button>
                        <button onClick={() => setPanel('')} className="flex-1 h-12 rounded-xl bg-white text-black text-[14px] font-bold">Done</button>
                    </div>
                </div>
            </SubDrawer>

            <SubDrawer id="language" isOpen={panel === 'language'} onClose={() => setPanel('')} title="Post language">
                <p className="px-4 text-[12.5px] text-zinc-400 leading-snug">Which languages is this post in? Up to 3. It helps people who filter their feeds by language.</p>
                <div className="px-3 pt-3 flex-shrink-0">
                    <div className="h-10 rounded-full bg-white/[0.07] border border-white/10 flex items-center gap-2 px-3">
                        <Icons.Search size={15} className="text-zinc-500" />
                        <input value={langSearch} onChange={(e) => setLangSearch(e.target.value)} placeholder="Search languages" aria-label="Search languages" className="flex-1 bg-transparent text-[14px] text-white placeholder:text-zinc-500 focus:outline-none" />
                    </div>
                </div>
                {/* The rounded box stays still; only its inside scrolls. */}
                <div className="mx-3 mt-3 bg-white/5 rounded-xl border border-white/5 overflow-hidden flex flex-col min-h-0" data-language-list>
                    <div className="overflow-y-auto no-scrollbar max-h-[42vh]" role="group" aria-label="Post languages">
                        {!langSearch && (
                            <>
                                <div className="sticky top-0 z-10 px-3 pt-2.5 pb-1.5 text-[10px] font-black text-white/40 uppercase tracking-[0.16em] bg-[#161616]">Recent</div>
                                <div className="divide-y divide-white/5">{recentLangs.map((c) => langRow(LANGUAGES.find((l) => l.code === c)!))}</div>
                            </>
                        )}
                        <div className="sticky top-0 z-10 px-3 pt-2.5 pb-1.5 text-[10px] font-black text-white/40 uppercase tracking-[0.16em] bg-[#161616] border-t border-white/5">{langSearch ? 'Languages' : 'All languages'}</div>
                        <div className="divide-y divide-white/5">{LANGUAGES.filter((l) => (langSearch || !recentLangs.includes(l.code)) && langMatches(l)).map(langRow)}</div>
                    </div>
                </div>
                <div className="px-3 pt-3 flex-shrink-0">
                    <button onClick={() => setPanel('')} className="w-full h-12 rounded-xl bg-white text-black text-[14px] font-bold">Done</button>
                </div>
            </SubDrawer>

            <SubDrawer id="alt" isOpen={panel === 'alt'} onClose={() => setPanel('')} title="Add alt text">
                <div className="px-3 flex flex-col gap-3">
                    {/* The note is as tall as the picture beside it: no empty gap under it (owner 2026-12-17). */}
                    <div className="flex gap-3 items-stretch">
                        {altTarget === 'gif' && cur.gif
                            ? <img src={cur.gif.preview} alt="" className="w-[84px] h-[84px] rounded-xl object-cover flex-shrink-0 bg-zinc-800" />
                            : altMedia && (isVideo(altMedia.file)
                                ? <video src={altMedia.url} muted className="w-[84px] h-[84px] rounded-xl object-cover flex-shrink-0 bg-zinc-800" />
                                : <img src={altMedia.url} alt="" className="w-[84px] h-[84px] rounded-xl object-cover flex-shrink-0 bg-zinc-800" />)}
                        <div className="flex-1 rounded-xl bg-blue-500/10 border border-blue-400/25 p-2.5 text-[11.5px] leading-[15px] text-blue-100 flex gap-1.5" data-alt-warning>
                            <Icons.CircleAlert size={15} className="text-blue-300 flex-shrink-0" />
                            <span>Alt text describes images for blind and low-vision users, and helps give context to everyone.</span>
                        </div>
                    </div>
                    <textarea
                        value={altText}
                        onChange={(e) => setAltText(e.target.value.slice(0, MAX_ALT))}
                        placeholder="Describe what's in it"
                        aria-label="Alt text"
                        rows={4}
                        className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-[14px] leading-[1.45] text-white placeholder:text-zinc-500 resize-none focus:outline-none focus:border-white/25"
                    />
                    <div className="flex justify-end text-[11px] text-zinc-500 -mt-1.5">{graphemes(altText).length} / {MAX_ALT}</div>
                    <button onClick={saveAlt} className="w-full h-12 rounded-xl bg-white text-black text-[14px] font-bold">Save</button>
                </div>
            </SubDrawer>

            {panel === 'camera' && (
                <Suspense fallback={null}>
                    <CameraCapture onClose={() => setPanel('')} onDone={(file) => { setPanel(''); handleFileSelect(file); }} />
                </Suspense>
            )}
            <SubDrawer id="gif" isOpen={panel === 'gif'} onClose={() => setPanel('')} label="Choose a GIF" height="78%">
                {panel === 'gif' && <GifPicker onPick={pickGif} />}
            </SubDrawer>

            <SubDrawer id="drafts" isOpen={panel === 'drafts'} onClose={() => setPanel('')} title="Drafts">
                <div className="px-3 overflow-y-auto no-scrollbar">
                    {drafts.length === 0 ? (
                        <p className="px-2 py-6 text-[13px] text-zinc-500 text-center">No drafts yet. When you cancel a post, you can save it here.</p>
                    ) : (
                        <Group className="mt-1">
                            {drafts.map((d) => {
                                const first = d.posts[0] ?? { text: '', files: [], labels: [] };
                                const media = d.posts.reduce((n, p) => n + p.files.length, 0);
                                const gif = d.posts.find((p) => p.gif)?.gif;
                                const what = d.posts.length > 1 ? `thread · ${d.posts.length} posts` : gif ? 'GIF' : media ? `${media} ${first.files.some((f) => isVideo(f)) ? 'video' : media > 1 ? 'photos' : 'photo'}` : 'text';
                                return (
                                    <div key={d.id} className="flex items-center gap-3 px-3 py-2.5" data-draft>
                                        <button onClick={() => loadDraft(d)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                                            <DraftThumb file={d.posts.flatMap((p) => p.files)[0]} gif={gif} />
                                            <span className="flex-1 min-w-0">
                                                <span className="block text-[13px] text-zinc-200 leading-tight line-clamp-2">{first.text || 'No text'}</span>
                                                <span className="block text-[11px] text-zinc-500 mt-0.5">{draftDate(d.savedAt)} · {what}</span>
                                            </span>
                                        </button>
                                        <button onClick={() => removeDraft(d.id)} aria-label="Delete draft" className="w-9 h-9 flex items-center justify-center text-zinc-500 hover:text-red-400"><Icons.Trash2 size={16} /></button>
                                    </div>
                                );
                            })}
                        </Group>
                    )}
                    <p className="px-1 pt-3 text-[11px] text-zinc-500">Drafts are kept on this device.</p>
                </div>
            </SubDrawer>

            {cropMedia && (
                <div className="absolute inset-0 pointer-events-auto z-[180]">
                    <CropEditor file={cropMedia.file} onCancel={() => setCropTarget('')} onDone={finishCrop} />
                </div>
            )}

            <EmojiDrawer
                isOpen={isEmojiDrawerOpen}
                onClose={() => setIsEmojiDrawerOpen(false)}
                onSelectEmoji={(emoji: string) => updateCur((p) => ({ text: p.text + emoji }))}
            />
        </div>
    );
};

export default CreatePostModal;
