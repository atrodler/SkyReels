import React, { useState, useEffect, useRef } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useBackOverlay } from '../hooks/useBackState';
import { Icons, CURRENT_USER } from '../constants';
import { User, Post } from '../types';
import { createPost } from '../services/atp';
import { LANGUAGES, languageName, readDeviceSettings } from '../utils/deviceSettings';
import { readDrafts, saveDraft, deleteDraft, type Draft, type DraftPost } from '../utils/drafts';
import EmojiDrawer from './EmojiDrawer';

interface CreatePostModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentUser?: User | null;
    quotedPost?: Post | null;
}

/** Bluesky's limit: 300 characters (graphemes: an emoji counts as one) per post. */
const MAX_CHARS = 300;
const segmenter = typeof Intl !== 'undefined' && (Intl as any).Segmenter ? new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s: string): string[] => segmenter ? Array.from(segmenter.segment(s), (g: any) => g.segment) : Array.from(s);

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
    try { const v = JSON.parse(localStorage.getItem(RECENT_LANGS_KEY) || '[]'); return Array.isArray(v) ? v.filter((c) => typeof c === 'string') : []; } catch { return []; }
};
const rememberLangs = (langs: string[]) => {
    const next = [...langs, ...readRecentLangs().filter((c) => !langs.includes(c))].slice(0, 6);
    try { localStorage.setItem(RECENT_LANGS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
};
/** Settings → post language, else the device's language, else English. */
const defaultLangs = () => {
    const chosen = readDeviceSettings().postLanguage;
    if (chosen) return [chosen];
    const device = (typeof navigator !== 'undefined' ? navigator.language || '' : '').slice(0, 2).toLowerCase();
    return [LANGUAGES.some((l) => l.code === device) ? device : 'en'];
};

const isVideo = (f: File) => f.type.startsWith('video/');

/** A small sheet over the composer (labels, language, drafts). */
const Panel: React.FC<{ id: string; title: string; onClose: () => void; children: React.ReactNode; top?: number }> = ({ id, title, onClose, children, top = 40 }) => (
    <div className="absolute inset-0 z-40" data-composer-panel={id}>
        <div className="absolute inset-0 bg-black/55 animate-fade-in" onClick={onClose} />
        <div className="absolute inset-x-0 bottom-0 rounded-t-[28px] border-t border-white/15 bg-[#0a0a0a]/90 backdrop-blur-3xl flex flex-col animate-slide-up overflow-hidden" style={{ top }}>
            <button onClick={onClose} aria-label="Close" className="flex justify-center pt-2.5 pb-1 flex-shrink-0"><span className="w-9 h-1 rounded-full bg-white/25" /></button>
            <h2 className="px-5 pt-1 text-[16px] font-black text-white flex-shrink-0">{title}</h2>
            {children}
        </div>
    </div>
);
const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="px-5 pt-4 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">{children}</div>
);
const Box: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5 overflow-hidden">{children}</div>
);
/** A picture/video of a draft, shown from its saved file. */
const DraftThumb: React.FC<{ file?: File }> = ({ file }) => {
    const [url, setUrl] = useState('');
    useEffect(() => {
        if (!file) return;
        const u = URL.createObjectURL(file);
        setUrl(u);
        return () => URL.revokeObjectURL(u);
    }, [file]);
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

type PanelId = '' | 'labels' | 'language' | 'drafts';

const CreatePostModal: React.FC<CreatePostModalProps> = ({ isOpen, onClose, currentUser, quotedPost }) => {
    const [text, setText] = useState('');
    const [tags, setTags] = useState<string[]>([]);
    const [isPosting, setIsPosting] = useState(false);
    const [postError, setPostError] = useState('');
    const [threadPosts, setThreadPosts] = useState<{ text: string, tags: string[], files: File[], previews: string[], labels: string[] }[]>([]);
    const [isEmojiDrawerOpen, setIsEmojiDrawerOpen] = useState(false);

    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [imagePreviews, setImagePreviews] = useState<string[]>([]);
    const [labels, setLabels] = useState<string[]>([]);
    const [langs, setLangs] = useState<string[]>(defaultLangs);
    const [langSearch, setLangSearch] = useState('');
    const [drafts, setDrafts] = useState<Draft[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Animation States
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);

    const [isExpanded, setIsExpanded] = useState(false);

    // Settings View State
    const [showSettings, setShowSettings] = useState(false);
    const [replyAccess, setReplyAccess] = useState<'ANYONE' | 'NOBODY' | 'SPECIFIC'>('ANYONE');
    const [limitedGroups, setLimitedGroups] = useState<Set<string>>(new Set());
    const [quoteAllowed, setQuoteAllowed] = useState(true);

    // Confirmation View State
    const [showConfirmation, setShowConfirmation] = useState(false);
    const [panel, setPanel] = useState<PanelId>('');
    const panelSetter = (id: PanelId) => (open: boolean) => setPanel(open ? id : (p) => (p === id ? '' : p) as PanelId);

    useBackOverlay('createPostSettings', isOpen && showSettings, setShowSettings);
    useBackOverlay('createPostConfirm', isOpen && showConfirmation, setShowConfirmation, { transient: true });
    useBackOverlay('createPostEmoji', isOpen && isEmojiDrawerOpen, setIsEmojiDrawerOpen);
    useBackOverlay('createPostLabels', isOpen && panel === 'labels', panelSetter('labels'));
    useBackOverlay('createPostLanguage', isOpen && panel === 'language', panelSetter('language'));
    useBackOverlay('createPostDrafts', isOpen && panel === 'drafts', panelSetter('drafts'));

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const contentScrollRef = useRef(null);

    const user = currentUser || CURRENT_USER;

    useEffect(() => {
        const urls = selectedFiles.map(file => URL.createObjectURL(file));
        setImagePreviews(urls);
        return () => {
            urls.forEach(url => URL.revokeObjectURL(url));
        };
    }, [selectedFiles]);

    // Labels are for media: none left once the media is gone.
    useEffect(() => { if (selectedFiles.length === 0) setLabels([]); }, [selectedFiles]);

    // The text box grows with the text (and fills the free room, see its flex-1).
    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        // Measured without growing (flex off), else the grown size would stick.
        el.style.flex = 'none';
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
        el.style.flex = '';
    }, [text, isRendered, showSettings, imagePreviews.length, threadPosts.length]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const picked = Array.from(e.target.files) as File[];
            const video = picked.find(isVideo);
            // One video, or up to 4 pictures (Bluesky's rule).
            if (video) setSelectedFiles([video]);
            else setSelectedFiles((prev) => [...prev.filter((f) => !isVideo(f)), ...picked].slice(0, 4));
            // Room for the media: full height.
            if (picked.length) setIsExpanded(true);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = ''; // reset so same file can be selected again if needed
        }
    };

    const removeImage = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;

        if (isOpen) {
            setIsExpanded(false); // Reset to compact immediately
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            // Wait for animation to finish (400ms)
            timeout = setTimeout(() => {
                setIsRendered(false);
                setShowSettings(false);
                setShowConfirmation(false);
                setPanel('');
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);

    const hasContent = text.trim().length > 0 || selectedFiles.length > 0 || threadPosts.length > 0;

    const handleBackdropClick = () => {
        if (showConfirmation) {
            setShowConfirmation(false);
            return;
        }
        if (panel) {
            setPanel('');
            return;
        }
        if (showSettings) {
            setShowSettings(false);
            return;
        }

        if (hasContent) {
            setShowConfirmation(true);
        } else {
            onClose();
        }
    };

    const clearAll = () => {
        setText('');
        setTags([]);
        setSelectedFiles([]);
        setImagePreviews([]);
        setLabels([]);
        setThreadPosts([]);
        setPostError('');
    };

    const handleDiscard = () => {
        clearAll();
        setShowConfirmation(false);
        onClose();
    };

    /** Everything written so far, as a draft (the thread's posts in order). */
    const currentDraft = (): Omit<Draft, 'id' | 'savedAt'> => ({
        posts: [
            ...threadPosts.map((p): DraftPost => ({ text: p.text, files: p.files, labels: p.labels })),
            ...(text.trim() || selectedFiles.length ? [{ text, files: selectedFiles, labels }] : []),
        ],
        langs,
    });

    const handleSaveDraft = async () => {
        try {
            await saveDraft(currentDraft());
        } catch (e) {
            console.error('Saving the draft failed', e);
            return; // keep everything on screen
        }
        clearAll();
        setShowConfirmation(false);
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
        const posts = draft.posts.length ? draft.posts : [{ text: '', files: [], labels: [] }];
        const last = posts[posts.length - 1];
        setThreadPosts(posts.slice(0, -1).map((p) => ({ text: p.text, tags: [], files: p.files, previews: [], labels: p.labels })));
        setText(last.text);
        setTags([]);
        setSelectedFiles(last.files);
        setLabels(last.labels);
        if (draft.langs?.length) setLangs(draft.langs);
        setPanel('');
    };

    const removeDraft = async (id: string) => {
        await deleteDraft(id).catch(() => undefined);
        setDrafts(await readDrafts());
    };

    const handlePost = async () => {
        if (!text.trim() && !quotedPost && selectedFiles.length === 0 && threadPosts.length === 0) return;
        setIsPosting(true);
        setPostError('');
        // Declared outside `try` so the `catch` block can restore unposted items.
        let pendingPosts: typeof threadPosts = [];
        try {
            const allPosts = [...threadPosts];
            if (text.trim() || selectedFiles.length > 0) {
                allPosts.push({ text, tags, files: selectedFiles, previews: imagePreviews, labels });
            }

            let rootRef = quotedPost ? { uri: quotedPost.uri, cid: quotedPost.cid } : undefined;
            let parentRef = quotedPost ? { uri: quotedPost.uri, cid: quotedPost.cid } : undefined;

            pendingPosts = [...allPosts];

            for (let i = 0; i < allPosts.length; i++) {
                const p = allPosts[i];
                let quoteRef = undefined;
                let replyRef = undefined;

                if (i === 0 && quotedPost) {
                    quoteRef = { uri: quotedPost.uri, cid: quotedPost.cid };
                } else if (rootRef && parentRef) {
                    replyRef = { root: rootRef, parent: parentRef };
                }

                const video = p.files.find(isVideo);
                const res = await createPost(
                    p.text, undefined, replyRef, quoteRef,
                    video ? undefined : p.files,
                    video ? { video: { file: video } } : undefined,
                    { langs, labels: p.labels },
                );

                if (res) {
                    if (i === 0) {
                        rootRef = { uri: res.uri, cid: res.cid };
                    }
                    parentRef = { uri: res.uri, cid: res.cid };

                    // Remove the successful post from the pending queue
                    pendingPosts.shift();

                    if (i < allPosts.length - 1) {
                        setThreadPosts([...pendingPosts.slice(0, -1)]);
                    }
                } else {
                    throw new Error("Failed to post part of the thread");
                }
            }

            // If we get here, everything posted successfully
            rememberLangs(langs);
            clearAll();
            onClose();
        } catch (e: any) {
            console.error("Post failed", e);
            setPostError(e?.message || 'The post could not be sent. Try again.');
            // If it fails mid-way, `pendingPosts` contains the unposted items
            if (pendingPosts.length > 0) {
                const failedPost = pendingPosts[0];
                setText(failedPost.text);
                setTags(failedPost.tags);
                setSelectedFiles(failedPost.files);
                setLabels(failedPost.labels);
                setImagePreviews(failedPost.previews || []);

                if (pendingPosts.length > 1) {
                    setThreadPosts(pendingPosts.slice(1));
                } else {
                    setThreadPosts([]);
                }
            }
            // Keep the modal open so the user can retry
        } finally {
            setIsPosting(false);
        }
    };

    const canAddThread = text.trim().length > 0 || selectedFiles.length > 0;
    const handleAddThread = () => {
        if (!canAddThread) return;
        setThreadPosts(prev => [...prev, { text, tags, files: selectedFiles, previews: imagePreviews, labels }]);
        setText('');
        setTags([]);
        setSelectedFiles([]);
        setImagePreviews([]);
        setLabels([]);
        if (!isExpanded) setIsExpanded(true);
        if (fileInputRef.current) fileInputRef.current.value = '';
        requestAnimationFrame(() => textareaRef.current?.focus());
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
            else handleBackdropClick();
        }
    };

    const chars = graphemes(text);
    const remainingChars = MAX_CHARS - chars.length;
    const isOverLimit = remainingChars < 0;
    const isApproachingLimit = remainingChars <= 20 && remainingChars >= 0;
    const progress = Math.min(chars.length / MAX_CHARS, 1);
    const threadOverLimit = threadPosts.some((p) => graphemes(p.text).length > MAX_CHARS);
    const ringColor = isOverLimit ? '#ef4444' : isApproachingLimit ? '#f59e0b' : '#60a5fa';

    // Logic for Interaction Settings
    const toggleGroup = (group: string) => {
        const newSet = new Set(limitedGroups);
        if (newSet.has(group)) {
            newSet.delete(group);
        } else {
            newSet.add(group);
        }
        setLimitedGroups(newSet);
        setReplyAccess('SPECIFIC');
    };

    const setAccess = (type: 'ANYONE' | 'NOBODY') => {
        setReplyAccess(type);
        setLimitedGroups(new Set()); // Clear specific selections when switching to main toggles
    };

    const getPrivacyLabel = () => {
        if (replyAccess === 'ANYONE') return 'Anyone can interact';
        if (replyAccess === 'NOBODY') return 'No one can reply';
        return `${limitedGroups.size > 0 ? limitedGroups.size : 'Selected'} groups`;
    };

    // Helper to highlight text over the limit
    const renderHighlightedText = () => {
        if (!isOverLimit) return <span className="text-transparent">{text}</span>;
        return (
            <>
                <span className="text-transparent">{chars.slice(0, MAX_CHARS).join('')}</span>
                <span className="bg-red-500/20 text-red-500 shadow-[0_0_10px_rgba(239,68,68,0.4)] rounded px-0.5 box-decoration-clone">{chars.slice(MAX_CHARS).join('')}</span>
            </>
        )
    };

    const toggleAdult = (val: string) => setLabels((prev) => {
        const rest = prev.filter((v) => !ADULT_LABELS.some((l) => l.val === v));
        return prev.includes(val) ? rest : [...rest, val];
    });
    const toggleGraphic = () => setLabels((prev) => prev.includes(GRAPHIC_LABEL.val) ? prev.filter((v) => v !== GRAPHIC_LABEL.val) : [...prev, GRAPHIC_LABEL.val]);
    const toggleLang = (code: string) => setLangs((prev) => {
        if (prev.includes(code)) return prev.length > 1 ? prev.filter((c) => c !== code) : prev;
        return prev.length >= MAX_LANGS ? prev : [...prev, code];
    });

    if (!isRendered) return null;
    const attachments = imagePreviews.length > 0 || (!!quotedPost && threadPosts.length === 0);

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
    const labelOption = (l: { val: string; name: string; desc: string }, on: boolean, onClick: () => void, role: 'radio' | 'checkbox') => (
        <button key={l.val} role={role} aria-checked={on} aria-label={l.name} onClick={onClick} className="w-full flex items-center gap-3 px-3 py-2.5 text-left">
            <span className={`w-5 h-5 ${role === 'radio' ? 'rounded-full' : 'rounded-md'} border-2 ${on ? 'border-orange-400' : 'border-zinc-600'} flex items-center justify-center flex-shrink-0`}>
                {on && (role === 'radio' ? <span className="w-2.5 h-2.5 rounded-full bg-orange-400" /> : <Icons.Check size={12} strokeWidth={3} className="text-orange-400" />)}
            </span>
            <span><span className="block text-[13px] font-bold text-white">{l.name}</span><span className="block text-[11px] text-zinc-500 leading-tight">{l.desc}</span></span>
        </button>
    );
    const avatar = (dim = false) => <img src={user.avatarUrl} className={`w-10 h-10 rounded-full border border-white/20 object-cover flex-shrink-0 ${dim ? 'opacity-70' : ''}`} alt="" />;

    return (
        <div className="absolute inset-0 z-[150] flex flex-col justify-end items-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/20 backdrop-blur-[2px] pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={handleBackdropClick}
            />

            {/* Bottom Sheet Content - Apple Liquid Glass Style */}
            <div
                data-composer
                className={`w-full md:max-w-md bg-zinc-900/50 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/20 shadow-[0_-10px_40px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.15)] pointer-events-auto relative flex flex-col transform transition-[transform,height] duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${isAnimating ? 'translate-y-0' : 'translate-y-full'} overflow-hidden ${isExpanded ? 'h-[90vh]' : 'h-[50vh] min-h-[360px] max-h-[90vh]'}`}
            >

                {/* CONFIRMATION: keep it as a draft? */}
                {showConfirmation && (
                    <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-xl flex flex-col justify-end p-3 animate-fade-in" onClick={() => setShowConfirmation(false)} data-draft-confirm>
                        <div className="bg-[#111]/95 border border-white/10 rounded-[26px] p-2 w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
                            <h3 className="text-[15px] font-bold text-white text-center pt-3">Save this post as a draft?</h3>
                            <p className="text-gray-500 text-center text-[12px] pb-3 px-4">You can finish it later from Drafts.</p>
                            <div className="flex flex-col gap-1.5">
                                <button onClick={handleSaveDraft} className="w-full h-12 rounded-full bg-white text-black text-[14px] font-bold">Save draft</button>
                                <button onClick={handleDiscard} className="w-full h-12 rounded-full bg-red-500/15 text-red-400 text-[14px] font-bold">Discard</button>
                                <button onClick={() => setShowConfirmation(false)} className="w-full h-12 rounded-full bg-white/10 text-white text-[14px] font-bold">Keep editing</button>
                            </div>
                        </div>
                    </div>
                )}

                {showSettings ? (
                    /* --- SECONDARY SETTINGS VIEW (Compact Mode) --- */
                    <div className="flex flex-col h-full animate-slide-up z-40 relative bg-transparent">
                        {/* Header with Back Button on Left */}
                        <div className="flex items-center px-4 py-3 border-b border-white/10 flex-shrink-0 bg-white/5">
                            <button onClick={() => setShowSettings(false)} className="p-2 -ml-2 text-white/70 hover:text-white transition-colors hover:bg-white/5 rounded-full">
                                <Icons.ChevronDown size={24} className="rotate-90" />
                            </button>
                            <h2 className="text-white font-bold text-base ml-2">Post interaction settings</h2>
                        </div>

                        {/* Body - Compact Spacing */}
                        <div className="p-4 flex-1 overflow-y-auto no-scrollbar">
                            <h3 className="text-xs font-bold text-white mb-2 uppercase tracking-wide opacity-80">Who can reply</h3>

                            {/* Main Toggles Row - Compact */}
                            <div className="flex gap-3 mb-3">
                                <button
                                    onClick={() => setAccess('ANYONE')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl border transition-all ${replyAccess === 'ANYONE' ? 'bg-blue-600/30 border-blue-500 text-white' : 'bg-white/5 border-transparent text-gray-400'}`}
                                >
                                    <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${replyAccess === 'ANYONE' ? 'border-blue-500 bg-blue-500' : 'border-gray-500'}`}>
                                        {replyAccess === 'ANYONE' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                                    </div>
                                    <span className="font-bold text-xs">Anyone</span>
                                </button>

                                <button
                                    onClick={() => setAccess('NOBODY')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl border transition-all ${replyAccess === 'NOBODY' ? 'bg-white/10 border-white/30 text-white' : 'bg-white/5 border-transparent text-gray-400'}`}
                                >
                                    <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${replyAccess === 'NOBODY' ? 'border-white bg-white' : 'border-gray-500'}`}>
                                        {replyAccess === 'NOBODY' && <div className="w-1.5 h-1.5 bg-black rounded-full" />}
                                    </div>
                                    <span className="font-bold text-xs">Nobody</span>
                                </button>
                            </div>

                            {/* Specific Groups Checkboxes - Tight spacing */}
                            <div className="space-y-0.5 mb-3 rounded-xl overflow-hidden bg-white/5 border border-white/5">
                                {[
                                    { id: 'followers', label: 'Your followers' },
                                    { id: 'following', label: 'People you follow' },
                                    { id: 'mentions', label: 'People you mention' }
                                ].map((group) => {
                                    const isSelected = limitedGroups.has(group.id);
                                    return (
                                        <button
                                            key={group.id}
                                            onClick={() => toggleGroup(group.id)}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition-colors text-left border-b border-white/5 last:border-0"
                                        >
                                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-blue-500 border-blue-500' : 'border-gray-500 bg-transparent'}`}>
                                                {isSelected && <Icons.Check size={12} className="text-white" />}
                                            </div>
                                            <span className={`text-xs font-medium ${isSelected ? 'text-white' : 'text-gray-400'}`}>{group.label}</span>
                                        </button>
                                    )
                                })}
                            </div>

                            {/* Lists Dropdown */}
                            <button className="w-full flex items-center justify-between px-4 py-3 bg-white/5 rounded-xl mb-4 hover:bg-white/10 transition-colors border border-white/5">
                                <span className="text-xs font-medium text-gray-400">Select from your lists</span>
                                <Icons.ChevronDown size={16} className="text-gray-500" />
                            </button>

                            {/* Quote Toggle */}
                            <div className="flex items-center justify-between px-4 py-3 bg-blue-900/20 rounded-xl border border-blue-500/30 mb-6">
                                <div className="flex items-center gap-2 text-white">
                                    <Icons.Quote size={16} filled />
                                    <span className="font-bold text-xs">Allow quote posts</span>
                                </div>
                                <button
                                    onClick={() => setQuoteAllowed(!quoteAllowed)}
                                    className={`w-10 h-6 rounded-full transition-colors relative ${quoteAllowed ? 'bg-blue-500' : 'bg-gray-600'}`}
                                >
                                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${quoteAllowed ? 'left-5' : 'left-1'}`} />
                                </button>
                            </div>

                            {/* Save Button */}
                            <button
                                onClick={() => setShowSettings(false)}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-colors shadow-lg shadow-blue-900/20 text-sm"
                            >
                                Save
                            </button>
                        </div>
                    </div>
                ) : (
                    /* --- COMPOSER VIEW --- */
                    <div className="flex flex-col h-full min-h-0">
                        {/* Header: same height as before; the thin grabber line sits in its top padding. */}
                        <div
                            className="relative flex justify-between items-center px-5 py-4 border-b border-white/10 touch-none flex-shrink-0"
                            onTouchStart={onHeaderTouchStart}
                            onTouchEnd={onHeaderTouchEnd}
                            data-composer-header
                        >
                            <button
                                onClick={() => setIsExpanded(!isExpanded)}
                                aria-label={isExpanded ? 'Make smaller' : 'Full screen'}
                                className="absolute top-0 left-1/2 -translate-x-1/2 w-16 h-4 flex justify-center pt-1.5"
                                data-composer-grabber
                            >
                                <span className="w-9 h-1 rounded-full bg-white/25" />
                            </button>
                            <button onClick={handleBackdropClick} className="text-white/70 hover:text-white text-[15px] font-medium transition-colors">Cancel</button>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={openDrafts}
                                    className="h-[30px] px-3 rounded-full bg-white/10 border border-white/10 text-white text-[13px] font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
                                    data-drafts-button
                                >
                                    <Icons.FileText size={14} />Drafts
                                </button>
                                <button
                                    onClick={handlePost}
                                    disabled={isPosting || isOverLimit || threadOverLimit}
                                    className="bg-white text-black hover:bg-gray-200 text-[14px] font-bold px-5 py-1.5 rounded-full transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)] transform active:scale-95 disabled:opacity-50 disabled:active:scale-100 flex items-center gap-2"
                                >
                                    {isPosting && <Icons.Loader2 size={14} className="animate-spin" />}
                                    {isPosting ? 'Posting...' : threadPosts.length > 0 ? 'Post all' : 'Post'}
                                </button>
                            </div>
                        </div>

                        {postError && <div className="mx-5 mt-2 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-[12px] flex-shrink-0" role="alert">{postError}</div>}

                        {/* Composer Body: the text box takes all the free room. */}
                        <div
                            ref={contentScrollRef}
                            className="flex-1 min-h-0 px-5 pt-4 pb-3 overflow-y-auto no-scrollbar relative flex flex-col"
                        >
                            {/* Earlier posts of the thread */}
                            {threadPosts.map((p, idx) => (
                                <div key={idx} className="flex gap-3 text-white/60 flex-shrink-0" data-thread-post>
                                    <div className="flex flex-col items-center pt-1">
                                        {avatar(true)}
                                        <div className="w-0.5 flex-1 bg-white/15 rounded-full my-1.5 min-h-[12px]" />
                                    </div>
                                    <div className="flex-1 min-w-0 flex flex-col pb-4">
                                        {idx === 0 && quotedPost && (
                                            <div className="mb-3 bg-white/5 border border-white/10 rounded-xl p-3 flex gap-3 opacity-80 pointer-events-none">
                                                <img src={quotedPost.author.avatarUrl} className="w-8 h-8 rounded-lg object-cover bg-gray-800 flex-shrink-0" alt="" />
                                                <div className="flex-1 min-w-0">
                                                    <span className="block text-xs font-bold text-white truncate">{quotedPost.author.displayName}</span>
                                                    <p className="text-xs text-gray-400 leading-snug line-clamp-2">{quotedPost.text}</p>
                                                </div>
                                            </div>
                                        )}
                                        <p className="text-[17px] leading-relaxed whitespace-pre-wrap font-sans break-words pt-1.5">{p.text}</p>
                                        {p.files.length > 0 && (
                                            <div className="flex gap-2 mt-2 overflow-x-auto no-scrollbar">
                                                {p.files.map((f, i) => <span key={i} className="opacity-80"><DraftThumb file={f} /></span>)}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}

                            {/* The post being written */}
                            <div className="flex gap-3 flex-[1_0_auto] min-h-[96px]">
                                <div className="flex flex-col items-center pt-1">
                                    {avatar()}
                                    <div className="w-0.5 flex-1 bg-white/15 rounded-full mt-1.5 min-h-[12px]" />
                                </div>

                                <div className="flex-1 min-w-0 flex flex-col relative">
                                    <div className={`relative flex flex-col ${attachments ? 'flex-none' : 'flex-[1_0_auto]'}`}>
                                        {/* Highlight of the text over the limit */}
                                        <div className="absolute inset-0 w-full bg-transparent pointer-events-none text-[18px] leading-relaxed whitespace-pre-wrap break-words font-sans pt-1.5" aria-hidden>
                                            {renderHighlightedText()}
                                        </div>
                                        <textarea
                                            ref={textareaRef}
                                            value={text}
                                            onChange={(e) => setText(e.target.value)}
                                            placeholder={quotedPost ? "Add a comment..." : threadPosts.length ? "Add another post" : "What's happening?"}
                                            className="w-full flex-[1_0_auto] min-h-[60px] pt-1.5 bg-transparent text-white caret-white text-[18px] leading-relaxed placeholder-white/30 resize-none focus:outline-none overflow-hidden relative z-10"
                                            style={{ backgroundColor: 'transparent' }}
                                            data-composer-text
                                        />
                                    </div>

                                    {/* Quoted post (on the first post) */}
                                    {quotedPost && threadPosts.length === 0 && (
                                        <div className="mt-3 mb-1 bg-[#1a1a1a] border border-white/10 rounded-xl p-3 flex gap-3 relative overflow-hidden cursor-default flex-shrink-0">
                                            <img src={quotedPost.author.avatarUrl} className="w-10 h-10 rounded-lg object-cover bg-gray-800 flex-shrink-0" alt="" />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 mb-0.5">
                                                    <span className="text-[13px] font-bold text-white truncate">{quotedPost.author.displayName}</span>
                                                    <span className="text-[11px] text-gray-500 truncate">@{quotedPost.author.handle.split('.')[0]}</span>
                                                    <span className="text-[11px] text-gray-600">· {quotedPost.createdAt}</span>
                                                </div>
                                                <p className="text-[13px] text-gray-300 leading-snug line-clamp-2">{quotedPost.text}</p>
                                            </div>
                                            {quotedPost.imageUrl && (
                                                <img src={quotedPost.imageUrl} className="w-12 h-12 rounded-lg object-cover ml-2 bg-gray-800" alt="" />
                                            )}
                                        </div>
                                    )}

                                    {/* Pictures / video of this post */}
                                    {imagePreviews.length > 0 && (
                                        <div className={`mt-2 grid gap-1.5 flex-shrink-0 ${imagePreviews.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`} data-composer-media>
                                            {imagePreviews.map((src, i) => (
                                                <div key={src} className="relative rounded-2xl overflow-hidden border border-white/10 bg-zinc-800" style={{ height: imagePreviews.length > 1 ? 130 : 200 }}>
                                                    {isVideo(selectedFiles[i])
                                                        ? <video src={src} muted playsInline className="w-full h-full object-cover" />
                                                        : <img src={src} className="w-full h-full object-cover" alt="" />}
                                                    <button onClick={() => removeImage(i)} aria-label="Remove" className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 border border-white/15 flex items-center justify-center">
                                                        <Icons.X size={13} strokeWidth={2.5} className="text-white" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {tags.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mt-2 z-20">
                                            {tags.map((tag, idx) => (
                                                <span key={idx} className="text-xs text-blue-300 font-bold bg-blue-500/20 px-2 py-1 rounded-md">#{tag}</span>
                                            ))}
                                        </div>
                                    )}
                                    {/* With media under the text, the free room below still writes when tapped. */}
                                    {attachments && <div className="flex-1 min-h-[16px] cursor-text" onClick={() => textareaRef.current?.focus()} />}
                                </div>
                            </div>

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

                        {/* Tools: media, emoji · language, characters left */}
                        <div className="flex items-center gap-1 px-4 h-[50px] border-t border-white/10 flex-shrink-0">
                            <button onClick={() => fileInputRef.current?.click()} aria-label="Add pictures or a video" disabled={selectedFiles.length >= 4 || selectedFiles.some(isVideo)}
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-blue-400 hover:bg-blue-500/10 transition-colors disabled:opacity-40"><Icons.Image size={22} /></button>
                            <button onClick={() => setIsEmojiDrawerOpen(true)} aria-label="Emoji"
                                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${isEmojiDrawerOpen ? 'bg-yellow-500/20 text-yellow-300' : 'text-yellow-400 hover:bg-yellow-500/10'}`}><Icons.Smile size={22} /></button>
                            <span className="flex-1" />
                            <button onClick={() => { setLangSearch(''); setPanel('language'); }} aria-label="Post language" data-language-button
                                className="h-7 px-2.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300 flex items-center gap-1 whitespace-nowrap max-w-[150px]">
                                <Icons.Languages size={13} className="flex-shrink-0" /><span className="truncate">{languageName(langs[0])}{langs.length > 1 ? ` +${langs.length - 1}` : ''}</span>
                            </button>
                            <span className="ml-2 flex items-center gap-1.5" data-char-count={remainingChars}>
                                {remainingChars <= 20 && <span className="text-[12px] font-bold" style={{ color: ringColor }}>{remainingChars}</span>}
                                <svg width="24" height="24" viewBox="0 0 24 24" aria-label={`${remainingChars} characters left`}>
                                    <circle cx="12" cy="12" r="9.5" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="2.5" />
                                    <circle cx="12" cy="12" r="9.5" fill="none" stroke={ringColor} strokeWidth="2.5" strokeLinecap="round"
                                        strokeDasharray={`${59.7 * progress} 60`} transform="rotate(-90 12 12)" className="transition-[stroke-dasharray] duration-200" />
                                </svg>
                            </span>
                        </div>

                        {/* Who can interact · Labels (with media) */}
                        <div className="flex items-center justify-between gap-2 px-4 h-[50px] border-t border-white/5 bg-black/20 flex-shrink-0">
                            <button
                                onClick={() => setShowSettings(true)}
                                className="h-8 px-3 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[12px] font-bold flex items-center gap-1.5 whitespace-nowrap"
                            >
                                <Icons.Globe size={14} />{getPrivacyLabel()}<Icons.ChevronRight size={13} />
                            </button>
                            {selectedFiles.length > 0 && (
                                <button
                                    onClick={() => setPanel('labels')}
                                    data-labels-button
                                    className={`h-8 px-3 rounded-full border text-[12px] font-bold flex items-center gap-1.5 whitespace-nowrap min-w-0 ${labels.length ? 'bg-orange-500/15 border-orange-400/40 text-orange-300' : 'bg-white/[0.06] border-white/10 text-zinc-300'}`}
                                >
                                    <Icons.ShieldAlert size={14} className="flex-shrink-0" /><span className="truncate">{labels.length ? labels.map(labelName).join(' · ') : 'Labels'}</span>
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {panel === 'labels' && (
                    <Panel id="labels" title="Add a content warning" onClose={() => setPanel('')}>
                        <p className="px-5 pt-1 text-[12px] text-zinc-400 leading-snug">Please add any content warning labels that are applicable for the media you are posting.</p>
                        <div className="flex-1 overflow-y-auto no-scrollbar pb-3">
                            <SectionTitle>Adult content</SectionTitle>
                            <Box>{ADULT_LABELS.map((l) => labelOption(l, labels.includes(l.val), () => toggleAdult(l.val), 'radio'))}</Box>
                            <SectionTitle>Other</SectionTitle>
                            <Box>{labelOption(GRAPHIC_LABEL, labels.includes(GRAPHIC_LABEL.val), toggleGraphic, 'checkbox')}</Box>
                        </div>
                        <div className="flex gap-2 px-4 pb-5 pt-2 flex-shrink-0">
                            <button onClick={() => setLabels([])} className="flex-1 h-11 rounded-full bg-white/10 text-white text-[14px] font-bold">Clear</button>
                            <button onClick={() => setPanel('')} className="flex-1 h-11 rounded-full bg-white text-black text-[14px] font-bold">Done</button>
                        </div>
                    </Panel>
                )}

                {panel === 'language' && (
                    <Panel id="language" title="Post language" onClose={() => setPanel('')}>
                        <p className="px-5 pt-1 text-[12px] text-zinc-400 leading-snug">Which languages is this post in? Up to 3. It helps people who filter their feeds by language.</p>
                        <div className="px-4 pt-3 flex-shrink-0">
                            <div className="h-10 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-2 px-3">
                                <Icons.Search size={15} className="text-zinc-500" />
                                <input value={langSearch} onChange={(e) => setLangSearch(e.target.value)} placeholder="Search languages" className="flex-1 bg-transparent text-[13px] text-white placeholder:text-zinc-500 focus:outline-none" />
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto no-scrollbar pb-3" role="group" aria-label="Post languages">
                            {!langSearch && (
                                <>
                                    <SectionTitle>Recent</SectionTitle>
                                    <Box>{recentLangs.map((c) => langRow(LANGUAGES.find((l) => l.code === c)!))}</Box>
                                </>
                            )}
                            <SectionTitle>{langSearch ? 'Languages' : 'All languages'}</SectionTitle>
                            <Box>{LANGUAGES.filter((l) => (langSearch || !recentLangs.includes(l.code)) && langMatches(l)).map(langRow)}</Box>
                        </div>
                        <div className="px-4 pb-5 pt-2 flex-shrink-0">
                            <button onClick={() => setPanel('')} className="w-full h-11 rounded-full bg-white text-black text-[14px] font-bold">Done</button>
                        </div>
                    </Panel>
                )}

                {panel === 'drafts' && (
                    <Panel id="drafts" title="Drafts" onClose={() => setPanel('')} top={80}>
                        <div className="flex-1 overflow-y-auto no-scrollbar pb-5">
                            {drafts.length === 0 ? (
                                <p className="px-5 pt-6 text-[13px] text-zinc-500 text-center">No drafts yet. When you cancel a post, you can save it here.</p>
                            ) : (
                                <Box>
                                    {drafts.map((d) => {
                                        const first = d.posts[0] ?? { text: '', files: [], labels: [] };
                                        const media = d.posts.reduce((n, p) => n + p.files.length, 0);
                                        const what = d.posts.length > 1 ? `thread · ${d.posts.length} posts` : media ? `${media} ${first.files.some(isVideo) ? 'video' : media > 1 ? 'photos' : 'photo'}` : 'text';
                                        return (
                                            <div key={d.id} className="flex items-center gap-3 px-3 py-2.5" data-draft>
                                                <button onClick={() => loadDraft(d)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                                                    <DraftThumb file={d.posts.flatMap((p) => p.files)[0]} />
                                                    <span className="flex-1 min-w-0">
                                                        <span className="block text-[13px] text-zinc-200 leading-tight line-clamp-2">{first.text || 'No text'}</span>
                                                        <span className="block text-[11px] text-zinc-500 mt-0.5">{draftDate(d.savedAt)} · {what}</span>
                                                    </span>
                                                </button>
                                                <button onClick={() => removeDraft(d.id)} aria-label="Delete draft" className="w-9 h-9 flex items-center justify-center text-zinc-500 hover:text-red-400"><Icons.Trash2 size={16} /></button>
                                            </div>
                                        );
                                    })}
                                </Box>
                            )}
                            <p className="px-5 pt-3 text-[11px] text-zinc-500">Drafts are kept on this device.</p>
                        </div>
                    </Panel>
                )}
            </div>

            <EmojiDrawer
                isOpen={isEmojiDrawerOpen}
                onClose={() => setIsEmojiDrawerOpen(false)}
                onSelectEmoji={(emoji) => setText(prev => prev + emoji)}
            />
        </div>
    );
};

export default CreatePostModal;
