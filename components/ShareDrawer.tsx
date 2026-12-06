import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { useBackState } from '../hooks/useBackState';
import { useAvatarColor } from '../hooks/useAvatarColor';
import { Icons } from '../constants';
import { Post, User } from '../types';
import { agent, getConversations, getFollowing, searchUsers, sendDirectMessage } from '../services/atp';
import { messageLock } from './NewMessageDrawer';
import { Cloud } from './AppLogo';
import {
    postLink, profileLink, SHARE_APPS, ShareApp, openShareApp, recentApps, copyText,
    canSystemShare, systemShare, shareImage, saveImage,
} from '../utils/share';
import { QR_CARD, QR_MARGIN, qrModules, cardColors, drawQrCard } from '../utils/qrCard';

/*
 * Share drawer (owner 2026-12-06; docs/design/share/options-5.png, QR = options-6.png Q1).
 * One glass sheet: what is shared on top → search people → a 4 × 2 grid of people
 * (multi-select; a lock on people who don't take messages from me) → Copy link →
 * Share to… / QR code → message + Send. Send really sends a Bluesky DM to each
 * person (the post goes as an embedded post; a profile as its link).
 * "Share to" and "QR code" open a second sheet over it (a back step each).
 */

const GRID_SIZE = 8;
const SEARCH_DELAY_MS = 250;
const COPIED_MS = 2000;
const NOTICE_MS = 3500;

interface ShareDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    post: Post | null;
    profile?: User;
}

type Sub = 'apps' | 'qr' | null;
interface Person { user: User; fromChat: boolean }

/** Why I can't send to them, or null. Someone I already chat with only stops taking messages when blocked or "nobody". */
const shareLock = ({ user, fromChat }: Person) => {
    if (!fromChat) return messageLock(user);
    if (user.viewer?.blocking || user.viewer?.blockedBy) return 'Blocked';
    return user.chatAllowIncoming === 'none' ? "Doesn't take messages" : null;
};

const firstName = (u: User) => (u.displayName || u.handle || '').trim().split(/\s+/)[0];
const shortLink = (url: string) => url.replace(/^https?:\/\//, '');

// ── Small parts ──

const Avatar: React.FC<{ user: User; size: number; className?: string }> = ({ user, size, className = '' }) => (
    user.avatarUrl
        ? <img src={user.avatarUrl} alt="" draggable={false} className={`rounded-full object-cover bg-gray-800 shrink-0 ${className}`} style={{ width: size, height: size }} />
        : <span className={`rounded-full bg-gradient-to-br from-blue-500 to-violet-600 text-white font-black flex items-center justify-center shrink-0 ${className}`} style={{ width: size, height: size, fontSize: size * 0.4 }}>{firstName(user).charAt(0).toUpperCase() || '?'}</span>
);

/** What is being shared: the post (photo, author, text) or the profile. */
const Preview: React.FC<{ post: Post | null; profile?: User }> = ({ post, profile }) => {
    const who = profile ?? post?.author;
    if (!who) return null;
    const image = profile ? '' : (post?.thumbUrl || post?.imageUrl || post?.images?.[0] || '');
    const line = profile ? (profile.description || '') : (post?.text || '');
    return (
        <div data-share-preview className="flex items-center gap-3 p-2.5 rounded-[16px] bg-white/5 border border-white/10">
            {profile
                ? <Avatar user={profile} size={44} />
                : image
                    ? <img src={image} alt="" draggable={false} className="w-[44px] h-[44px] rounded-[10px] object-cover bg-gray-800 shrink-0" />
                    : <span className="w-[44px] h-[44px] rounded-[10px] bg-gradient-to-br from-blue-500/40 to-violet-600/40 flex items-center justify-center shrink-0"><Icons.AlignLeft size={18} className="text-white/80" /></span>}
            <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[13px] text-white truncate"><span className="font-bold">{who.displayName || who.handle}</span> <span className="text-gray-400">@{who.handle}</span></div>
                {line && <div className="text-[12px] text-gray-400 truncate mt-0.5">{line}</div>}
            </div>
        </div>
    );
};

const SheetHeader: React.FC<{ title: string; onBack?: () => void; onClose: () => void }> = ({ title, onBack, onClose }) => (
    <div className="flex items-center gap-2 h-[40px] px-4 shrink-0">
        {onBack && (
            <button type="button" onClick={onBack} aria-label="Back" className="w-[30px] h-[30px] -ml-1 rounded-full bg-white/10 flex items-center justify-center text-white active:scale-90 transition-transform">
                <Icons.ChevronLeft size={18} />
            </button>
        )}
        <h2 className="flex-1 text-[18px] font-black text-white">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-white active:scale-90 transition-transform">
            <Icons.X size={16} />
        </button>
    </div>
);

/** A wide rounded tile: icon box + name + one line (design E5). */
const WideTile: React.FC<{ icon: any; label: string; sub?: string; onClick: () => void; done?: boolean; className?: string; ariaLabel?: string }> = ({ icon: Icon, label, sub, onClick, done, className = '', ariaLabel }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? label}
        className={`min-w-0 h-[56px] rounded-[16px] border flex items-center gap-2.5 px-2.5 text-left transition-colors duration-300 active:scale-[0.98] ${done ? 'bg-green-500/15 border-green-500/40' : 'bg-white/5 border-white/10'} ${className}`}
    >
        <span className={`w-[32px] h-[32px] rounded-[10px] flex items-center justify-center shrink-0 transition-colors duration-300 ${done ? 'bg-green-500/25 text-green-400' : 'bg-white/[0.08] text-white'}`}>
            {done ? <Icons.Check size={17} strokeWidth={2.5} /> : <Icon size={17} />}
        </span>
        <span className="min-w-0 leading-tight">
            <span className={`block text-[13px] font-bold truncate ${done ? 'text-green-400' : 'text-white'}`}>{label}</span>
            {sub && <span className="block text-[10.5px] text-gray-500 truncate">{sub}</span>}
        </span>
    </button>
);

const PersonCell: React.FC<{ person: Person; selected: boolean; onTap: (p: Person) => void }> = ({ person, selected, onTap }) => {
    const lock = shareLock(person);
    const name = firstName(person.user);
    return (
        <button
            type="button"
            data-share-person={person.user.handle}
            aria-pressed={selected}
            aria-label={`${person.user.displayName || person.user.handle}${lock ? `, ${lock}` : ''}`}
            onClick={() => onTap(person)}
            className="flex flex-col items-center gap-1.5 min-w-0 active:scale-95 transition-transform"
        >
            <span className="relative">
                <Avatar user={person.user} size={58} className={`border-2 transition-colors ${selected ? 'border-blue-500' : 'border-transparent'} ${lock ? 'opacity-40' : ''}`} />
                {selected && <span className="absolute -bottom-0.5 -right-0.5 w-[20px] h-[20px] rounded-full bg-blue-500 border-2 border-[#111] flex items-center justify-center"><Icons.Check size={11} strokeWidth={3.5} className="text-white" /></span>}
                {lock && <span className="absolute inset-0 flex items-center justify-center"><Icons.Lock size={16} className="text-white/90" /></span>}
            </span>
            <span className={`text-[11px] truncate max-w-[72px] ${selected ? 'text-white font-bold' : lock ? 'text-gray-600' : 'text-gray-400'}`}>{name}</span>
        </button>
    );
};

/** A second sheet over the main one ("Share to", "QR code"): its own slide, drag down = back. */
const SubSheet: React.FC<{ open: boolean; label: string; onBack: () => void; children: React.ReactNode }> = ({ open, label, onBack, children }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (open) { setIsRendered(true); return; }
        setIsAnimating(false);
        const t = setTimeout(() => setIsRendered(false), 400);
        return () => clearTimeout(t);
    }, [open]);
    useOpeningSlide(open && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(ref, isRendered, onBack);
    if (!isRendered) return null;
    return (
        <div className="absolute inset-0 z-10 flex items-end justify-center pointer-events-none" data-share-sub>
            <div className={`absolute inset-0 bg-black/40 pointer-events-auto transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onBack} />
            <div
                ref={ref}
                role="dialog"
                aria-label={label}
                className={`relative w-full max-w-md max-h-[calc(100dvh-70px)] flex flex-col rounded-t-[28px] bg-[#0a0a0a]/90 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="mx-auto w-10 h-1.5 rounded-full bg-white/20 mt-2 mb-2 shrink-0" />
                {children}
            </div>
        </div>
    );
};

// ── "Share to": recent apps (wide), all apps (squares), the phone's own menu ──

const APP_LOOK: Record<string, { bg: string; glyph: React.ReactNode }> = {
    whatsapp: { bg: '#25D366', glyph: <Icons.MessageCircle size={20} /> },
    telegram: { bg: '#2AABEE', glyph: <Icons.Send size={18} /> },
    x: { bg: '#000', glyph: <span className="text-[17px] font-black leading-none">𝕏</span> },
    facebook: { bg: '#1877F2', glyph: <span className="text-[22px] font-black leading-none">f</span> },
    threads: { bg: '#000', glyph: <span className="text-[19px] font-black leading-none">@</span> },
    reddit: { bg: '#FF4500', glyph: <Icons.Bot size={19} /> },
    linkedin: { bg: '#0A66C2', glyph: <span className="text-[15px] font-black leading-none">in</span> },
    email: { bg: '#4b5563', glyph: <Icons.Mail size={18} /> },
    sms: { bg: '#16a34a', glyph: <Icons.MessageSquare size={18} /> },
};
const AppBadge: React.FC<{ app: ShareApp; size: number }> = ({ app, size }) => (
    <span className="rounded-full flex items-center justify-center text-white shrink-0 border border-white/10" style={{ width: size, height: size, background: APP_LOOK[app.id]?.bg }}>{APP_LOOK[app.id]?.glyph}</span>
);

const AppsSheet: React.FC<{ post: Post | null; profile?: User; url: string; text: string; title: string; onNotice: (m: string) => void }> = ({ post, profile, url, text, title, onNotice }) => {
    const [recent, setRecent] = useState<ShareApp[]>(() => recentApps());
    const rest = SHARE_APPS.filter(a => !recent.some(r => r.id === a.id));
    const open = (app: ShareApp) => { openShareApp(app, url, text); setRecent(recentApps()); };
    const openSystem = async () => {
        try { if (!(await systemShare({ title, text, url }))) onNotice("This browser can't open the phone's menu"); }
        catch { onNotice("Couldn't open the phone's menu"); }
    };
    return (
        <div className="flex flex-col min-h-0">
            <div className="overflow-y-auto no-scrollbar px-4 pb-3">
                <Preview post={post} profile={profile} />
                {recent.length > 0 && (
                    <section aria-label="Recent">
                        <h3 className="mt-4 mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">Recent</h3>
                        <div className="grid grid-cols-2 gap-2">
                            {recent.map(app => (
                                <button key={app.id} type="button" data-share-app={app.id} onClick={() => open(app)} className="h-[56px] rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-2.5 active:scale-[0.98] transition-transform">
                                    <AppBadge app={app} size={34} /><span className="text-[13px] font-bold text-white truncate">{app.name}</span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}
                <section aria-label="All">
                    {recent.length > 0 && <h3 className="mt-4 mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">All</h3>}
                    <div className={`grid grid-cols-4 gap-2 ${recent.length ? '' : 'mt-4'}`}>
                        {rest.map(app => (
                            <button key={app.id} type="button" data-share-app={app.id} onClick={() => open(app)} className="h-[80px] rounded-[16px] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2 active:scale-95 transition-transform">
                                <AppBadge app={app} size={38} /><span className="text-[11px] font-bold text-white">{app.name}</span>
                            </button>
                        ))}
                    </div>
                </section>
            </div>
            {canSystemShare() && (
                <div className="px-4 pt-1 pb-[calc(20px+env(safe-area-inset-bottom))] shrink-0">
                    <button type="button" onClick={openSystem} className="w-full h-[56px] rounded-[16px] bg-white/10 border border-white/15 flex items-center justify-center gap-2.5 text-white active:scale-[0.98] transition-transform">
                        <span className="w-[34px] h-[34px] rounded-full bg-white/10 flex items-center justify-center"><Icons.Smartphone size={18} /></span>
                        <span className="text-left leading-tight"><span className="block text-[13px] font-bold">All apps</span><span className="block text-[10.5px] text-gray-400">The phone's own menu</span></span>
                    </button>
                </div>
            )}
        </div>
    );
};

// ── QR code (design Q1): card in the post's colors, classic black squares ──

const QrSvg: React.FC<{ text: string; size: number }> = ({ text, size }) => {
    const path = useMemo(() => {
        const { size: n, isDark } = qrModules(text);
        let d = '';
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (isDark(x, y)) d += `M${x + QR_MARGIN} ${y + QR_MARGIN}h1v1h-1z`;
        return { d, total: n + QR_MARGIN * 2 };
    }, [text]);
    return (
        <svg width={size} height={size} viewBox={`0 0 ${path.total} ${path.total}`} shapeRendering="crispEdges" role="img" aria-label="QR code">
            <path d={path.d} fill="#000" />
        </svg>
    );
};

const QrSheet: React.FC<{ who: User; url: string; colorImage: string; colorKey: string; fileName: string; kind: 'post' | 'profile'; onNotice: (m: string) => void }> = ({ who, url, colorImage, colorKey, fileName, kind, onNotice }) => {
    const colors = cardColors(useAvatarColor(colorImage || undefined, colorKey));
    const [busy, setBusy] = useState<'save' | 'share' | null>(null);
    const [saved, setSaved] = useState(false);
    const savedTimer = useRef<ReturnType<typeof setTimeout>>();
    useEffect(() => () => clearTimeout(savedTimer.current), []);
    const name = who.displayName || who.handle;
    const image = () => drawQrCard({ link: url, name, handle: who.handle, avatarUrl: who.avatarUrl, colors });
    const showSaved = () => { setSaved(true); clearTimeout(savedTimer.current); savedTimer.current = setTimeout(() => setSaved(false), COPIED_MS); };
    const download = async () => {
        setBusy('save');
        try { await saveImage(await image(), fileName); showSaved(); }
        catch (e) { console.error('QR save failed', e); onNotice("Couldn't save the image"); }
        finally { setBusy(null); }
    };
    const share = async () => {
        setBusy('share');
        try { if ((await shareImage(await image(), fileName, name)) === 'saved') showSaved(); }
        catch (e) { console.error('QR share failed', e); onNotice("Couldn't share the image"); }
        finally { setBusy(null); }
    };
    const c = QR_CARD;
    return (
        <div className="flex flex-col min-h-0 overflow-y-auto no-scrollbar">
            <div
                data-qr-card
                className="mx-auto mt-2 shrink-0 flex flex-col items-center shadow-[0_10px_40px_rgba(0,0,0,0.5)]"
                style={{ width: c.width, padding: c.pad, gap: c.gap, borderRadius: c.radius, background: `linear-gradient(170deg, ${colors[0]}, ${colors[1]})` }}
            >
                <div className="flex flex-col items-center gap-2 text-white text-center max-w-full">
                    <Avatar user={who} size={c.avatar} className="border-2 border-white/80" />
                    <div className="max-w-full leading-tight">
                        <div className="text-[16px] font-black truncate">{name}</div>
                        <div className="text-[12px] opacity-80 truncate">@{who.handle}</div>
                    </div>
                </div>
                <div className="bg-white" style={{ padding: c.qrPad, borderRadius: c.qrRadius }}><QrSvg text={url} size={c.qr} /></div>
                <div className="flex items-center gap-1.5 text-white text-[13px] font-black" style={{ height: c.footer }}><Cloud size={20} />SkyReels</div>
            </div>
            <p className="text-center text-[12px] text-gray-400 mt-4 px-6">Point a phone's camera at it to open the {kind}</p>
            <div className="mt-auto px-4 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] flex gap-2 shrink-0">
                <button type="button" onClick={download} disabled={!!busy} className={`flex-1 h-[48px] rounded-full font-bold text-[14px] flex items-center justify-center gap-2 transition-colors duration-300 active:scale-[0.98] ${saved ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white'}`}>
                    {busy === 'save' ? <Icons.Loader2 size={17} className="animate-spin" /> : saved ? <Icons.Check size={17} strokeWidth={2.5} /> : <Icons.Download size={17} />}{saved ? 'Saved' : 'Download'}
                </button>
                <button type="button" onClick={share} disabled={!!busy} className="flex-1 h-[48px] rounded-full bg-white text-black font-bold text-[14px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform">
                    {busy === 'share' ? <Icons.Loader2 size={17} className="animate-spin" /> : <Icons.Share size={17} />}Share image
                </button>
            </div>
        </div>
    );
};

// ── The drawer ──

const ShareDrawer: React.FC<ShareDrawerProps> = ({ isOpen, onClose, post, profile }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);

    const [sub, setSub] = useState<Sub>(null);
    const [query, setQuery] = useState('');
    const [people, setPeople] = useState<Person[] | null>(null);
    const [results, setResults] = useState<Person[] | null>(null);
    const [searching, setSearching] = useState(false);
    const [selected, setSelected] = useState<Map<string, Person>>(() => new Map());
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [copied, setCopied] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const copiedTimer = useRef<ReturnType<typeof setTimeout>>();
    const noticeTimer = useRef<ReturnType<typeof setTimeout>>();

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            setSub(null);
            timeout = setTimeout(() => {
                setIsRendered(false);
                setQuery(''); setResults(null); setPeople(null); setSelected(new Map());
                setMessage(''); setSending(false); setSent(false); setCopied(false); setNotice(null);
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered && !sub, onClose);
    useEffect(() => () => { clearTimeout(copiedTimer.current); clearTimeout(noticeTimer.current); }, []);

    // "Share to" / "QR code" are back steps; Escape closes them first.
    useBackState<Sub>('shareSub', { kind: 'overlay', key: sub ?? '', value: sub, restore: (v) => setSub(v ?? null) });
    useEffect(() => {
        if (!sub) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            setSub(null);
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [sub]);

    const showNotice = useCallback((m: string) => {
        setNotice(m);
        clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
    }, []);

    // People: whom I chat with first, then whom I follow — once per opening.
    useEffect(() => {
        if (!isOpen || people) return;
        const me = agent.session?.did;
        if (!me) { setPeople([]); return; }
        let cancelled = false;
        Promise.all([
            getConversations(undefined, 30).then(r => r.conversations).catch(() => []),
            getFollowing(me, 50).then(r => r.users).catch(() => [] as User[]),
        ]).then(([convos, follows]) => {
            if (cancelled) return;
            const seen = new Set<string>([me]);
            const list: Person[] = [];
            for (const c of convos) if (c.status !== 'request' && c.peer?.id && !seen.has(c.peer.id)) { seen.add(c.peer.id); list.push({ user: c.peer, fromChat: true }); }
            for (const u of follows) if (!seen.has(u.id)) { seen.add(u.id); list.push({ user: u, fromChat: false }); }
            setPeople(list);
        });
        return () => { cancelled = true; };
    }, [isOpen, people]);

    // Searching people on Bluesky, a moment after typing stops.
    useEffect(() => {
        const term = query.trim();
        if (!term) { setResults(null); setSearching(false); return; }
        setSearching(true);
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const { items } = await searchUsers(term, GRID_SIZE);
                if (!cancelled) setResults(items.filter(u => u.id !== agent.session?.did).map(u => ({ user: u, fromChat: false })));
            } finally { if (!cancelled) setSearching(false); }
        }, SEARCH_DELAY_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query]);

    const who = profile ?? post?.author ?? null;
    const url = profile ? profileLink(profile) : post ? postLink(post) : '';
    const shareText = profile ? `${profile.displayName || profile.handle} on Bluesky` : (post?.text || '').slice(0, 120);
    const title = profile ? 'Share profile' : 'Share post';

    // The grid: search matches (mine first, then Bluesky's), or my people; picked people stay visible.
    const shown = useMemo(() => {
        const term = query.trim().toLowerCase();
        const mine = people ?? [];
        let base: Person[];
        if (term) {
            const hit = (p: Person) => [p.user.displayName, p.user.handle].some(v => (v || '').toLowerCase().includes(term));
            const local = mine.filter(hit);
            const ids = new Set(local.map(p => p.user.id));
            base = [...local, ...(results ?? []).filter(p => !ids.has(p.user.id))].slice(0, GRID_SIZE);
        } else {
            base = mine.slice(0, GRID_SIZE);
            const ids = new Set(base.map(p => p.user.id));
            const extra = [...selected.values()].filter(p => !ids.has(p.user.id));
            if (extra.length) base = [...extra, ...base].slice(0, GRID_SIZE);
        }
        return base;
    }, [query, people, results, selected]);

    const togglePerson = (p: Person) => {
        const lock = shareLock(p);
        if (lock) { showNotice(`${p.user.displayName || p.user.handle}: ${lock.toLowerCase()}`); return; }
        setSelected(prev => {
            const next = new Map(prev);
            if (next.has(p.user.id)) next.delete(p.user.id); else next.set(p.user.id, p);
            return next;
        });
    };

    const copyLink = async () => {
        try {
            await copyText(url);
            setCopied(true);
            clearTimeout(copiedTimer.current);
            copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
        } catch { showNotice("Couldn't copy the link"); }
    };

    const buildMessage = () => {
        const note = message.trim();
        if (post && !profile) return { text: note, embed: { $type: 'app.bsky.embed.record', record: { uri: post.uri, cid: post.cid } } };
        // A profile goes as its link (a DM can only embed a post).
        const text = note ? `${note}\n${url}` : url;
        const bytes = new TextEncoder();
        const start = bytes.encode(text.slice(0, text.length - url.length)).length;
        return { text, facets: [{ index: { byteStart: start, byteEnd: start + bytes.encode(url).length }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }] }] };
    };

    const send = async () => {
        const to = [...selected.values()];
        if (!to.length || sending || sent) return;
        setSending(true);
        const msg = buildMessage();
        const outcome = await Promise.allSettled(to.map(p => sendDirectMessage(p.user.id, msg)));
        const failed = to.filter((_, i) => outcome[i].status === 'rejected');
        outcome.forEach(o => { if (o.status === 'rejected') console.error('Share send failed', o.reason); });
        setSending(false);
        if (!failed.length) {
            setSent(true);
            setTimeout(onClose, 900);
            return;
        }
        setSelected(new Map(failed.map(p => [p.user.id, p])));
        showNotice(failed.length === to.length ? "Couldn't send it" : `Couldn't send to ${failed.map(p => firstName(p.user)).join(', ')}`);
    };

    if (!isRendered) return null;
    const count = selected.size;
    const loading = query.trim() ? (searching && shown.length === 0) : people === null;

    return (
        <div className="absolute inset-0 z-[920] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`relative w-full max-w-md bg-[#0a0a0a]/75 backdrop-blur-3xl saturate-150 rounded-t-[28px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} max-h-[calc(100dvh-70px)] flex flex-col`}
            >
                <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto mt-2 mb-2 pointer-events-none flex-shrink-0" />
                <SheetHeader title={title} onClose={onClose} />

                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-2">
                    <Preview post={post} profile={profile} />

                    <div className="mt-3 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:bg-white/10 transition-colors">
                        <Icons.Search size={16} className="text-gray-500 flex-shrink-0" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search people"
                            aria-label="Search people"
                            className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200"
                        />
                        {searching && <Icons.Loader2 size={15} className="animate-spin text-gray-500 shrink-0" />}
                    </div>

                    <div aria-label="People" className="mt-5 min-h-[190px]">
                        {loading ? (
                            <div className="h-[190px] flex items-center justify-center"><Icons.Loader2 size={20} className="animate-spin text-gray-500" /></div>
                        ) : shown.length === 0 ? (
                            <p className="h-[190px] flex items-center justify-center text-[13px] text-gray-500">{query.trim() ? 'No one found' : 'No one to send it to yet'}</p>
                        ) : (
                            <div className="grid grid-cols-4 gap-y-3">
                                {shown.map(p => <PersonCell key={p.user.id} person={p} selected={selected.has(p.user.id)} onTap={togglePerson} />)}
                            </div>
                        )}
                    </div>

                    <div className="mt-4 flex flex-col gap-2 pb-3">
                        <WideTile icon={Icons.Link} label={copied ? 'Link copied' : 'Copy link'} ariaLabel="Copy link" sub={shortLink(url)} onClick={copyLink} done={copied} />
                        <div className="grid grid-cols-2 gap-2">
                            <WideTile icon={Icons.Share} label="Share to…" ariaLabel="Share to" sub="Other apps" onClick={() => setSub('apps')} />
                            <WideTile icon={Icons.QrCode} label="QR code" sub="Show it to scan" onClick={() => setSub('qr')} />
                        </div>
                    </div>
                </div>

                <div className="px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] flex gap-2 shrink-0">
                    <input
                        type="text"
                        value={message}
                        maxLength={1000}
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
                        placeholder="Add a message..."
                        aria-label="Add a message"
                        className="flex-1 min-w-0 h-[44px] rounded-full bg-white/5 border border-white/10 px-4 text-[14px] text-gray-200 placeholder-gray-500 focus:outline-none focus:bg-white/10"
                    />
                    <button
                        type="button"
                        onClick={send}
                        disabled={!count || sending}
                        aria-label={count ? `Send to ${count}` : 'Send'}
                        className={`h-[44px] px-5 rounded-full font-bold text-[14px] flex items-center gap-2 shrink-0 transition-colors duration-300 ${sent ? 'bg-green-500 text-white' : count ? 'bg-blue-500 text-white active:scale-95' : 'bg-white/10 text-white/40'}`}
                    >
                        {sending ? <Icons.Loader2 size={16} className="animate-spin" /> : sent ? <Icons.Check size={16} strokeWidth={2.5} /> : <Icons.Send size={16} />}
                        {sent ? 'Sent' : count ? `Send (${count})` : 'Send'}
                    </button>
                </div>

            </div>

            <SubSheet open={sub === 'apps'} label="Share to" onBack={() => setSub(null)}>
                <SheetHeader title="Share to" onBack={() => setSub(null)} onClose={onClose} />
                <div className="pt-2 min-h-0 flex flex-col"><AppsSheet post={post} profile={profile} url={url} text={shareText} title={title} onNotice={showNotice} /></div>
            </SubSheet>
            <SubSheet open={sub === 'qr'} label="QR code" onBack={() => setSub(null)}>
                <SheetHeader title="QR code" onBack={() => setSub(null)} onClose={onClose} />
                {who && (
                    <QrSheet
                        who={who}
                        url={url}
                        kind={profile ? 'profile' : 'post'}
                        colorImage={profile ? (profile.avatarUrl || '') : (post?.thumbUrl || post?.imageUrl || post?.images?.[0] || who.avatarUrl || '')}
                        colorKey={profile ? profile.id : (post?.id || who.id)}
                        fileName={`skyreels-qr-${(profile ? profile.handle : (post?.uri || '').split('/').pop()) || 'share'}.png`}
                        onNotice={showNotice}
                    />
                )}
            </SubSheet>
            {notice && (
                <div role="status" className="absolute z-20 left-4 right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] px-3 py-2 rounded-[12px] bg-[#1a1a1a]/95 border border-white/10 text-[12.5px] text-white text-center animate-fade-in pointer-events-none">{notice}</div>
            )}
        </div>
    );
};

export default ShareDrawer;
