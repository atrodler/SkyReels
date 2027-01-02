import { SheetGrip } from '../shared/SheetGrip';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { notify } from '../../services/notices';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackState } from '../../hooks/useBackState';
import { useQrBackground } from '../../hooks/useQrBackground';
import { loadPhoto } from '../../utils/qrBackground';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { Icons, type IconType } from '../../constants';
import { Post, User } from '../../types';
import { isSignedOut, agent, getConversations, getFollowing, searchUsers, sendDirectMessage } from '../../services/atp';
import { messageLock } from '../messages/NewMessageDrawer';
import { Cloud } from '../app/AppLogo';
import {
    postLink, profileLink, feedLink, SharedFeed, SHARE_APPS, ShareApp, openShareApp, recentApps, copyText,
    canSystemShare, systemShare, shareImage, saveImage,
} from '../../utils/share';
import { isDesktop } from '../../utils/desktop';
import { QR_BRAND, QR_CARD, QR_MARGIN, QR_TAG, QR_TAG_ICONS, QR_TAG_STROKE, type QrPostKind, drawQrCard, layoutQrCard, qrFonts, qrFontsReady, qrModules, trackingOf } from '../../utils/qrCard';

/*
 * Share drawer (owner 2026-12-06; docs/history/design/share/options-5.png, options-6.png Q1,
 * options-7.png). One glass sheet: what is shared on top → search people → a 4 × 2
 * grid of people (multi-select; the 8th place is "See more" when there are more) →
 * Copy link → Share to… / QR code → message + Send. Send really sends a Bluesky DM
 * to each person (the post goes as an embedded post; a profile as its link).
 * People who don't take messages from me are never shown.
 * "Share to", "QR code" and "See more" (a long list of people) are views of the same
 * sheet: its content slides sideways and its height follows (a back step each;
 * back / Escape / pulling it down return to the main view).
 * While the keyboard is open the sheet sits on top of it, and the preview folds away.
 */

const GRID_SIZE = 8;
const SEARCH_LIMIT = 40;
const SEARCH_DELAY_MS = 250;
const COPIED_MS = 2000;

interface ShareDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    post: Post | null;
    profile?: User;
    /** A custom feed (from the feed details drawer). */
    feed?: SharedFeed;
}

type View = 'main' | 'apps' | 'qr' | 'list';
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
const Preview: React.FC<{ post: Post | null; profile?: User; feed?: SharedFeed }> = ({ post, profile, feed }) => {
    if (feed) return (
        <div data-share-preview className="flex items-center gap-2.5 p-2 rounded-xl bg-white/5 border border-white/5">
            {feed.avatar
                ? <img src={feed.avatar} alt="" draggable={false} className="w-[38px] h-[38px] rounded-lg object-cover bg-gray-800 shrink-0" />
                : <span className="w-[38px] h-[38px] rounded-lg bg-white/10 flex items-center justify-center shrink-0"><Icons.Hash size={18} className="text-white/80" /></span>}
            <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[12px] text-white font-bold truncate">{feed.name}</div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">Feed by @{feed.creatorHandle}</div>
            </div>
        </div>
    );
    const who = profile ?? post?.author;
    if (!who) return null;
    const image = profile ? '' : (post?.thumbUrl || post?.imageUrl || post?.images?.[0] || '');
    const line = profile ? (profile.description || '') : (post?.text || '');
    return (
        <div data-share-preview className="flex items-center gap-2.5 p-2 rounded-xl bg-white/5 border border-white/5">
            {profile
                ? <Avatar user={profile} size={38} />
                : image
                    ? <img src={image} alt="" draggable={false} className="w-[38px] h-[38px] rounded-lg object-cover bg-gray-800 shrink-0" />
                    : <span className="w-[38px] h-[38px] rounded-lg bg-gradient-to-br from-blue-500/40 to-violet-600/40 flex items-center justify-center shrink-0"><Icons.AlignLeft size={18} className="text-white/80" /></span>}
            <div className="min-w-0 flex-1 leading-tight">
                <div className="text-[12px] text-white truncate"><span className="font-bold">{who.displayName || who.handle}</span> <span className="text-gray-500">@{who.handle}</span></div>
                {line && <div className="text-[11px] text-gray-400 truncate mt-0.5">{line}</div>}
            </div>
        </div>
    );
};

const SheetHeader: React.FC<{ title: string; onBack?: () => void; onClose: () => void }> = ({ title, onBack, onClose }) => (
    <div className="flex items-center gap-2 h-[30px] px-4 mb-2.5 shrink-0">
        {onBack && (
            <button type="button" onClick={onBack} aria-label="Back" className="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400 active:scale-90 transition-transform">
                <Icons.ChevronLeft size={15} />
            </button>
        )}
        <h2 className="flex-1 text-[13px] font-bold text-white">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400 active:scale-90 transition-transform">
            <Icons.X size={13} />
        </button>
    </div>
);

/** A wide rounded tile: icon box + name + one line (design E5). */
const WideTile: React.FC<{ icon: IconType; label: string; sub?: string; onClick: () => void; done?: boolean; className?: string; ariaLabel?: string }> = ({ icon: Icon, label, sub, onClick, done, className = '', ariaLabel }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? label}
        className={`min-w-0 h-[48px] rounded-xl border flex items-center gap-2.5 px-2.5 text-left transition-colors duration-300 active:scale-[0.98] ${done ? 'bg-emerald-500/10 border-emerald-400/25' : 'bg-white/5 border-white/5 [@media(hover:hover)]:hover:bg-white/10'} ${className}`}
    >
        <span className={`w-[30px] h-[30px] rounded-lg flex items-center justify-center shrink-0 transition-colors duration-300 ${done ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-gray-300'}`}>
            {done ? <Icons.Check size={16} strokeWidth={2.5} /> : <Icon size={16} />}
        </span>
        <span className="min-w-0 leading-tight">
            <span className={`block text-[12.5px] font-bold truncate ${done ? 'text-emerald-300' : 'text-white'}`}>{label}</span>
            {sub && <span className="block text-[10.5px] text-gray-500 truncate">{sub}</span>}
        </span>
    </button>
);

/** Avatar size in the main grid (bigger than the See more list's rows). */
const GRID_AVATAR = 56;

const PersonCell: React.FC<{ person: Person; selected: boolean; onTap: (p: Person) => void }> = ({ person, selected, onTap }) => (
    <button
        type="button"
        data-share-person={person.user.handle}
        aria-pressed={selected}
        aria-label={person.user.displayName || person.user.handle}
        onClick={() => onTap(person)}
        className="flex flex-col items-center gap-1 min-w-0 active:scale-95 transition-transform"
    >
        <span className="relative">
            <Avatar user={person.user} size={GRID_AVATAR} className={`border-2 transition-colors ${selected ? 'border-blue-500' : 'border-transparent'}`} />
            {selected && <span className="absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-blue-500 border-2 border-[#151515] flex items-center justify-center"><Icons.Check size={10} strokeWidth={3.5} className="text-white" /></span>}
        </span>
        <span className={`text-[10px] font-bold truncate max-w-[72px] ${selected ? 'text-white' : 'text-gray-400'}`}>{firstName(person.user)}</span>
    </button>
);

/**
 * The grid's last place when there are more people than fit (design "M1", owner
 * 2026-12-06, docs/history/design/share/options-10.png): the next people's faces stacked in a
 * grey circle, a white "+n" badge; opens the long list.
 */
const SeeMoreCell: React.FC<{ count: number; next: Person[]; onClick: () => void }> = ({ count, next, onClick }) => (
    <button type="button" onClick={onClick} aria-label={`See more, ${count} more`} className="flex flex-col items-center gap-1 min-w-0 active:scale-95 transition-transform">
        <span className="relative" style={{ width: GRID_AVATAR, height: GRID_AVATAR }}>
            <span data-see-more-faces className="w-full h-full rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center">
                <span className="flex -space-x-2.5">
                    {next.slice(0, 3).map(p => <Avatar key={p.user.id} user={p.user} size={22} className="border-2 border-[#1a1a1a]" />)}
                </span>
            </span>
            <span className="absolute -bottom-0.5 -right-1 h-[18px] min-w-[18px] px-1 rounded-full bg-white text-black text-[9.5px] font-black leading-none flex items-center justify-center border-2 border-[#151515]">+{count}</span>
        </span>
        <span className="text-[10px] font-bold text-gray-400">See more</span>
    </button>
);

/** A row of the long list (See more): avatar, name, handle and a round check. */
const PersonRow: React.FC<{ person: Person; selected: boolean; onTap: (p: Person) => void }> = ({ person, selected, onTap }) => (
    <button
        type="button"
        data-share-row={person.user.handle}
        aria-pressed={selected}
        aria-label={person.user.displayName || person.user.handle}
        onClick={() => onTap(person)}
        className="w-full h-[52px] px-3 flex items-center gap-3 text-left border-b border-white/5 last:border-b-0 active:bg-white/10 transition-colors"
    >
        <Avatar user={person.user} size={34} />
        <span className="flex-1 min-w-0 leading-tight">
            <span className="block text-[13px] font-bold text-white truncate">{person.user.displayName || person.user.handle}</span>
            <span className="block text-[11px] text-gray-500 truncate">@{person.user.handle}</span>
        </span>
        {selected
            ? <span className="w-[22px] h-[22px] rounded-full bg-blue-500 flex items-center justify-center shrink-0"><Icons.Check size={13} strokeWidth={3} className="text-white" /></span>
            : <span className="w-[22px] h-[22px] rounded-full border-2 border-white/20 shrink-0" />}
    </button>
);

// ── "Share to": recent apps (wide), all apps (squares), the phone's own menu ──

const APP_LOOK: Record<string, { bg: string; glyph: React.ReactNode }> = {
    whatsapp: { bg: '#25D366', glyph: <Icons.MessageCircle size={20} /> },
    telegram: { bg: '#2AABEE', glyph: <Icons.Send size={18} /> },
    x: { bg: '#000', glyph: <span className="text-[0.9em] font-black leading-none">𝕏</span> },
    facebook: { bg: '#1877F2', glyph: <span className="text-[1.2em] font-black leading-none">f</span> },
    threads: { bg: '#000', glyph: <span className="text-[1em] font-black leading-none">@</span> },
    reddit: { bg: '#FF4500', glyph: <Icons.Bot size={19} /> },
    linkedin: { bg: '#0A66C2', glyph: <span className="text-[0.8em] font-black leading-none">in</span> },
    email: { bg: '#4b5563', glyph: <Icons.Mail size={18} /> },
    sms: { bg: '#16a34a', glyph: <Icons.MessageSquare size={18} /> },
};
/** Same size and look as the post menu's quick tiles. */
const APP_TILE = 'h-[60px] rounded-xl bg-white/5 border border-white/5 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-transform [@media(hover:hover)]:hover:bg-white/10';
const AppBadge: React.FC<{ app: ShareApp; size: number }> = ({ app, size }) => (
    <span className="rounded-full flex items-center justify-center text-white shrink-0 border border-white/10 [&_svg]:w-[60%] [&_svg]:h-[60%]" style={{ width: size, height: size, background: APP_LOOK[app.id]?.bg, fontSize: size * 0.5 }}>{APP_LOOK[app.id]?.glyph}</span>
);

const AppsSheet: React.FC<{ post: Post | null; profile?: User; feed?: SharedFeed; url: string; title: string; onNotice: (m: string) => void }> = ({ post, profile, feed, url, title, onNotice }) => {
    const [recent, setRecent] = useState<ShareApp[]>(() => recentApps());
    const rest = SHARE_APPS.filter(a => !recent.some(r => r.id === a.id));
    // Only the link goes out (owner 2026-12-06), never the post's text.
    const open = (app: ShareApp) => { openShareApp(app, url); setRecent(recentApps()); };
    const openSystem = async () => {
        try { if (!(await systemShare({ title, url }))) onNotice("This browser can't open the phone's menu"); }
        catch { onNotice("Couldn't open the phone's menu"); }
    };
    return (
        <div className="flex flex-col min-h-0">
            <div className={`overflow-y-auto no-scrollbar px-3 ${canSystemShare() ? 'pb-2.5' : 'pb-[calc(16px+env(safe-area-inset-bottom))]'}`}>
                <Preview post={post} profile={profile} feed={feed} />
                {recent.length > 0 && (
                    <section aria-label="Recent">
                        <h3 className="mt-2.5 mb-[5px] px-1 h-[13px] flex items-center gap-1 text-gray-500"><Icons.Clock size={11.5} strokeWidth={2.25} /><span className="text-[10px] font-bold text-gray-400 leading-none">Recent</span></h3>
                        <div className="grid grid-cols-4 gap-1.5">
                            {recent.map(app => (
                                <button key={app.id} type="button" data-share-app={app.id} onClick={() => open(app)} className={APP_TILE}>
                                    <AppBadge app={app} size={22} /><span className="text-[10px] font-bold text-gray-300 leading-none">{app.name}</span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}
                <section aria-label="All">
                    {recent.length > 0 && <h3 className="mt-2.5 mb-[5px] px-1 h-[13px] flex items-center gap-1 text-gray-500"><Icons.LayoutGrid size={11.5} strokeWidth={2.25} /><span className="text-[10px] font-bold text-gray-400 leading-none">All</span></h3>}
                    <div className={`grid grid-cols-4 gap-1.5 ${recent.length ? '' : 'mt-2.5'}`}>
                        {rest.map(app => (
                            <button key={app.id} type="button" data-share-app={app.id} onClick={() => open(app)} className={APP_TILE}>
                                <AppBadge app={app} size={22} /><span className="text-[10px] font-bold text-gray-300 leading-none">{app.name}</span>
                            </button>
                        ))}
                    </div>
                </section>
            </div>
            {canSystemShare() && (
                <div className="px-3 pb-[calc(16px+env(safe-area-inset-bottom))] shrink-0">
                    <button type="button" onClick={openSystem} className="w-full h-[48px] rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-2.5 text-white active:scale-[0.98] transition-transform">
                        <span className="w-[30px] h-[30px] rounded-lg bg-white/[0.06] flex items-center justify-center text-gray-300"><Icons.Smartphone size={16} /></span>
                        <span className="text-left leading-tight"><span className="block text-[12.5px] font-bold">All apps</span><span className="block text-[10.5px] text-gray-500">The phone's own menu</span></span>
                    </button>
                </div>
            )}
        </div>
    );
};

// ── QR code (design Q1): the photo out of focus behind it, the author's in its middle, classic black squares ──

const QrSvg: React.FC<{ text: string; size: number }> = ({ text, size }) => {
    const path = useMemo(() => {
        const { size: n, isDark } = qrModules(text);
        let d = '';
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (isDark(x, y)) d += `M${x + QR_MARGIN} ${y + QR_MARGIN}h1v1h-1z`;
        return { d, total: n + QR_MARGIN * 2 };
    }, [text]);
    return (
        <svg className="block" width={size} height={size} viewBox={`0 0 ${path.total} ${path.total}`} shapeRendering="crispEdges" role="img" aria-label="QR code">
            <path d={path.d} fill="#000" />
        </svg>
    );
};

/** The drawer's `saturate-150` makes all in it more colourful: undone for the card, which must look like the image it saves. */
const NO_SATURATE = 'saturate(calc(1 / 1.5))';
const QrSheet: React.FC<{ who: User; url: string; photo: string; photoKey: string; fileName: string; kind: 'post' | 'profile' | 'feed'; post?: QrPostKind; onNotice: (m: string) => void }> = ({ who, url, photo, photoKey, fileName, kind, post, onNotice }) => {
    // Made when the sheet opens (see ShareDrawer); if it isn't ready yet, the card waits for it.
    const background = useQrBackground(photo || undefined, photoKey);
    const [fonts, setFonts] = useState(qrFontsReady);
    useEffect(() => {
        if (fonts) return;
        let gone = false;
        void qrFonts().then(() => { if (!gone) setFonts(true); });
        return () => { gone = true; };
    }, [fonts]);
    const ready = !!background && fonts;
    // The author's photo for the saved image, ready by the time Download or Share is tapped.
    useEffect(() => { if (who.avatarUrl) loadPhoto(who.avatarUrl).catch(() => {}); }, [who.avatarUrl]);
    const [busy, setBusy] = useState<'save' | 'share' | null>(null);
    const [saved, setSaved] = useState(false);
    const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(savedTimer.current), []);
    const name = who.displayName || who.handle;
    const words = useMemo(() => layoutQrCard(name, who.handle), [name, who.handle, fonts]);
    const image = () => drawQrCard({ link: url, name, handle: who.handle, avatarUrl: who.avatarUrl, background: background!, post });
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
                data-ready={ready || undefined}
                className={`mx-auto mt-2 shrink-0 text-white shadow-[0_10px_40px_rgba(0,0,0,0.5)] transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0'}`}
                style={{ width: c.width, height: words.height, padding: `${c.pad}px ${c.pad}px ${c.bottom}px`, borderRadius: c.radius, background: background ? `url(${background}) center / 100% 100%` : undefined, filter: NO_SATURATE }}
            >
                <div className="relative bg-white" style={{ padding: c.qrPad, borderRadius: c.qrRadius }}>
                    <QrSvg text={url} size={c.qr} />
                    <span className="absolute inset-0 m-auto rounded-full bg-white" style={{ width: c.avatar + c.avatarRing * 2, height: c.avatar + c.avatarRing * 2, padding: c.avatarRing }}>
                        <Avatar user={who} size={c.avatar} />
                    </span>
                    {post && (
                        <span data-qr-tag={post} className="absolute left-1/2 -translate-x-1/2 flex items-center rounded-full font-extrabold uppercase whitespace-nowrap" style={{ top: -c.tagUp, height: c.tag, padding: `0 ${c.tagPad}px`, gap: c.tagGap, fontSize: c.tagText, letterSpacing: `${c.tagTracking}em`, background: c.tagColor }}>
                            <svg width={c.tagIcon} height={c.tagIcon} viewBox="0 0 24 24" fill={post === 'video' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={QR_TAG_STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={QR_TAG_ICONS[post]} /></svg>
                            {QR_TAG}
                        </span>
                    )}
                </div>
                <div data-qr-name className="font-black uppercase whitespace-nowrap text-center" style={{ marginTop: c.nameGap, fontSize: words.nameSize, lineHeight: `${words.lineHeight}px` }}>
                    {words.lines.map((line, i) => <div key={i} style={{ letterSpacing: `${trackingOf(line, c.nameTracking)}em` }}>{line}{' '}</div>)}
                </div>
                <div className="flex items-center justify-between" style={{ marginTop: c.lineGap, height: c.pill }}>
                    <span data-qr-handle className="h-full flex items-center rounded-full bg-black/[0.38] border border-white/[0.18] font-bold whitespace-nowrap" style={{ padding: `0 ${c.pillPad}px`, fontSize: words.handleSize }}>{words.handle}</span>
                    {words.word
                        ? <span data-qr-brand className="flex items-center font-black uppercase" style={{ gap: c.cloudGap, fontSize: c.word, letterSpacing: `${c.wordTracking}em` }}><Cloud size={c.cloud} />{QR_BRAND}</span>
                        : <Cloud size={c.cloudAlone} className="shrink-0" />}
                </div>
            </div>
            <p className="text-center text-[11px] text-gray-500 mt-3 px-6">Point a phone's camera at it to open the {kind}</p>
            <div className="mt-auto px-3 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] flex gap-1.5 shrink-0">
                <button type="button" onClick={download} disabled={!!busy || !ready} className={`flex-1 h-[44px] rounded-xl border font-bold text-[12.5px] flex items-center justify-center gap-1.5 transition-colors duration-300 active:scale-[0.98] ${saved ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300' : 'bg-white/5 border-white/5 text-white'}`}>
                    {busy === 'save' ? <Icons.Loader2 size={15} className="animate-spin" /> : saved ? <Icons.Check size={15} strokeWidth={2.5} /> : <Icons.Download size={15} />}{saved ? 'Saved' : 'Download'}
                </button>
                <button type="button" onClick={share} disabled={!!busy || !ready} className="flex-1 h-[44px] rounded-xl bg-white text-black font-bold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
                    {busy === 'share' ? <Icons.Loader2 size={15} className="animate-spin" /> : <Icons.Share size={15} />}Share image
                </button>
            </div>
        </div>
    );
};

// ── The drawer ──

const VIEW_TITLES: Record<View, string> = { main: '', apps: 'Share to', qr: 'QR code', list: 'People' };
const SLIDE_MS = 320;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SLIDE_KEYFRAMES = `@keyframes share-from-right{from{transform:translateX(28%);opacity:0}to{transform:none;opacity:1}}
@keyframes share-from-left{from{transform:translateX(-28%);opacity:0}to{transform:none;opacity:1}}`;

const ShareDrawer: React.FC<ShareDrawerProps> = ({ isOpen, onClose, post, profile, feed }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);

    const [view, setView] = useState<View>('main');
    const [slideFrom, setSlideFrom] = useState<'right' | 'left' | null>(null);
    const heightBefore = useRef<number | null>(null);
    const [query, setQuery] = useState('');
    const [searchFocused, setSearchFocused] = useState(false);
    const [people, setPeople] = useState<Person[] | null>(null);
    const [results, setResults] = useState<Person[] | null>(null);
    const [searching, setSearching] = useState(false);
    const [selected, setSelected] = useState<Map<string, Person>>(() => new Map());
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [copied, setCopied] = useState(false);
    const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const keyboard = useKeyboardInset(isOpen);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => {
                setIsRendered(false);
                setView('main'); setSlideFrom(null);
                setQuery(''); setResults(null); setPeople(null); setSelected(new Map());
                setMessage(''); setSending(false); setSent(false); setCopied(false);
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);

    /** Changes the sheet's view: the content slides sideways and the height follows. */
    const goTo = useCallback((next: View) => {
        setView(prev => {
            if (prev === next) return prev;
            heightBefore.current = bodyRef.current?.offsetHeight ?? null;
            setSlideFrom(next === 'main' ? 'left' : 'right');
            return next;
        });
    }, []);
    const backToMain = useCallback(() => goTo('main'), [goTo]);
    useLayoutEffect(() => {
        const el = bodyRef.current, from = heightBefore.current;
        heightBefore.current = null;
        if (!el || from == null || isDesktop()) return; // big screens: useSheetResize
        el.style.transition = '';
        el.style.height = '';
        const to = el.offsetHeight;
        if (Math.abs(to - from) < 2) return;
        el.style.height = `${from}px`;
        void el.offsetHeight;
        el.style.transition = `height ${SLIDE_MS}ms ${EASE}`;
        el.style.height = `${to}px`;
        const t = setTimeout(() => { el.style.transition = ''; el.style.height = ''; }, SLIDE_MS + 30);
        return () => clearTimeout(t);
    }, [view]);

    // Pulling it down: closes it from the main view, goes back to it from the others.
    useSheetDrag(drawerRef, isRendered, view === 'main' ? onClose : backToMain, view !== 'main');
    useEffect(() => () => { clearTimeout(copiedTimer.current); }, []);

    // The other views are back steps; Escape returns from them first.
    useBackState<View | null>('shareSub', { kind: 'overlay', key: view === 'main' ? '' : view, value: view === 'main' ? null : view, restore: (v) => goTo(v ?? 'main') });
    useEffect(() => {
        if (view === 'main') return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            goTo('main');
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [view, goTo]);

    const showNotice = useCallback((m: string) => notify(m), []);

    // People: whom I chat with first, then whom I follow — once per opening. Only people who take messages from me.
    useEffect(() => {
        if (!isOpen || people) return;
        const me = agent.did;
        if (!me) { setPeople([]); return; }
        let cancelled = false;
        Promise.all([
            getConversations(undefined, 30).then(r => r.conversations).catch(() => []),
            getFollowing(me, 100).then(r => r.users).catch(() => [] as User[]),
        ]).then(([convos, follows]) => {
            if (cancelled) return;
            const seen = new Set<string>([me]);
            const list: Person[] = [];
            const add = (p: Person) => { if (!seen.has(p.user.id)) { seen.add(p.user.id); if (!shareLock(p)) list.push(p); } };
            for (const c of convos) if (c.status !== 'request' && !c.isUnwritten && !c.group && c.peer?.id) add({ user: c.peer, fromChat: true });
            for (const u of follows) add({ user: u, fromChat: false });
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
                const { items } = await searchUsers(term, SEARCH_LIMIT);
                if (!cancelled) setResults(items.filter(u => u.id !== agent.did).map(u => ({ user: u, fromChat: false })).filter(p => !shareLock(p)));
            } finally { if (!cancelled) setSearching(false); }
        }, SEARCH_DELAY_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query]);

    // A feed's QR card shows the feed (its photo and name) with its creator's handle.
    const who: User | null = feed
        ? ({ id: feed.uri, handle: feed.creatorHandle || '', displayName: feed.name, avatarUrl: feed.avatar } as User)
        : profile ?? post?.author ?? null;
    const url = feed ? feedLink(feed) : profile ? profileLink(profile) : post ? postLink(post) : '';
    const title = feed ? 'Share feed' : profile ? 'Share profile' : 'Share post';
    // The QR card's background, made as soon as the sheet opens so the card shows it at once.
    const qrPhoto = feed ? (feed.avatar || '') : profile ? (profile.avatarUrl || '') : (post?.thumbUrl || post?.imageUrl || post?.images?.[0] || who?.avatarUrl || '');
    const qrPhotoKey = feed ? feed.uri : profile ? profile.id : (post?.id || who?.id || '');
    useQrBackground(qrPhoto || undefined, qrPhotoKey, isOpen);

    // Everyone matching: my people that match first, then Bluesky's results.
    const matching = useMemo(() => {
        const term = query.trim().toLowerCase();
        const mine = people ?? [];
        if (!term) return mine;
        const hit = (p: Person) => [p.user.displayName, p.user.handle].some(v => (v || '').toLowerCase().includes(term));
        const local = mine.filter(hit);
        const ids = new Set(local.map(p => p.user.id));
        return [...local, ...(results ?? []).filter(p => !ids.has(p.user.id))];
    }, [query, people, results]);

    // The grid: 8 people, or 7 + "See more"; people picked elsewhere stay visible when not searching.
    const grid = useMemo(() => {
        let base = matching;
        if (!query.trim()) {
            const ids = new Set(base.slice(0, GRID_SIZE).map(p => p.user.id));
            const extra = [...selected.values()].filter(p => !ids.has(p.user.id));
            if (extra.length) base = [...extra, ...base.filter(p => !extra.some(x => x.user.id === p.user.id))];
        }
        const more = base.length > GRID_SIZE ? base.length - (GRID_SIZE - 1) : 0;
        return { shown: more ? base.slice(0, GRID_SIZE - 1) : base, more, next: more ? base.slice(GRID_SIZE - 1, GRID_SIZE + 2) : [] };
    }, [matching, query, selected]);

    const togglePerson = (p: Person) => {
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
        if (post && !profile && !feed) return { text: note, embed: { $type: 'app.bsky.embed.record', record: { uri: post.uri, cid: post.cid } } };
        // A profile or a feed goes as its link (a DM can only embed a post).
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
    const typing = searchFocused && keyboard > 0;
    const loading = query.trim() ? (searching && matching.length === 0) : people === null;

    const searchBox = (
        <div className="h-[36px] rounded-[12px] bg-black/25 border border-white/[0.06] flex items-center gap-2 px-2.5 focus-within:border-white/20 transition-colors shrink-0">
            <Icons.Search size={14} className="text-gray-500 flex-shrink-0" />
            <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                enterKeyHint="search"
                placeholder="Search people"
                aria-label="Search people"
                className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200"
            />
            {searching
                ? <Icons.Loader2 size={15} className="animate-spin text-gray-500 shrink-0" />
                : query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="text-gray-500 shrink-0"><Icons.X size={15} /></button>}
        </div>
    );

    const sendBar = (
        <div className={`px-3 pt-2.5 flex gap-1.5 shrink-0 ${keyboard ? 'pb-3' : 'pb-[calc(16px+env(safe-area-inset-bottom))]'}`}>
            <input
                type="text"
                value={message}
                maxLength={1000}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
                placeholder="Add a message..."
                aria-label="Add a message"
                className="flex-1 min-w-0 h-[40px] rounded-xl bg-white/5 border border-white/5 px-3 text-[13px] text-gray-200 placeholder-gray-500 focus:outline-none focus:bg-white/10"
            />
            <button
                type="button"
                onClick={send}
                disabled={!count || sending}
                aria-label={count ? `Send to ${count}` : 'Send'}
                className={`h-[40px] px-4 rounded-xl font-bold text-[12.5px] flex items-center gap-1.5 shrink-0 transition-colors duration-300 ${sent ? 'bg-emerald-500 text-white' : count ? 'bg-blue-500 text-white active:scale-95' : 'bg-white/5 border border-white/5 text-gray-500'}`}
            >
                {sending ? <Icons.Loader2 size={14} className="animate-spin" /> : sent ? <Icons.Check size={14} strokeWidth={2.5} /> : <Icons.Send size={14} />}
                {sent ? 'Sent' : count ? `Send (${count})` : 'Send'}
            </button>
        </div>
    );

    const emptyText = query.trim() ? 'No one found' : 'No one to send it to yet';

    const mainView = (
        <>
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 flex flex-col gap-2.5">
                {!typing && <Preview post={post} profile={profile} feed={feed} />}
                {/* Sending it to people is a message: only with an account. */}
                {!isSignedOut() && <div className="rounded-xl bg-white/5 border border-white/5 p-2.5 flex flex-col gap-2.5">
                {searchBox}
                <div aria-label="People" className="min-h-[150px]">
                    {loading ? (
                        <div className="h-[150px] flex items-center justify-center"><Icons.Loader2 size={20} className="animate-spin text-gray-500" /></div>
                    ) : grid.shown.length === 0 ? (
                        <p className="h-[150px] flex items-center justify-center text-[12px] text-gray-500">{emptyText}</p>
                    ) : (
                        <div className="grid grid-cols-4 gap-y-2.5">
                            {grid.shown.map(p => <PersonCell key={p.user.id} person={p} selected={selected.has(p.user.id)} onTap={togglePerson} />)}
                            {grid.more > 0 && <SeeMoreCell count={grid.more} next={grid.next} onClick={() => goTo('list')} />}
                        </div>
                    )}
                </div>
                </div>}
                <div className="flex flex-col gap-1.5">
                    <WideTile icon={Icons.Link} label={copied ? 'Link copied' : 'Copy link'} ariaLabel="Copy link" sub={shortLink(url)} onClick={copyLink} done={copied} />
                    <div className="grid grid-cols-2 gap-1.5">
                        <WideTile icon={Icons.Share} label="Share to…" ariaLabel="Share to" sub="Other apps" onClick={() => goTo('apps')} />
                        <WideTile icon={Icons.QrCode} label="QR code" sub="Show it to scan" onClick={() => goTo('qr')} />
                    </div>
                </div>
            </div>
            {isSignedOut() ? <div className="shrink-0 h-[calc(16px+env(safe-area-inset-bottom))]" /> : sendBar}
        </>
    );

    const picked = [...selected.values()];
    const listView = (
        <>
            <SheetHeader title={VIEW_TITLES.list} onBack={backToMain} onClose={onClose} />
            <div className="px-3 shrink-0">{searchBox}</div>
            {picked.length > 0 && (
                <div className="px-3 pt-2.5 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0" aria-label="Selected">
                    {picked.map(p => (
                        <button key={p.user.id} type="button" onClick={() => togglePerson(p)} aria-label={`Remove ${p.user.displayName || p.user.handle}`} className="h-[28px] pl-1 pr-2 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center gap-1.5 text-[12px] font-bold text-white shrink-0">
                            <Avatar user={p.user} size={20} />{firstName(p.user)}<Icons.X size={12} className="text-blue-200" />
                        </button>
                    ))}
                    <span className="text-[11px] text-gray-500 flex items-center ml-1 shrink-0">{picked.length} selected</span>
                </div>
            )}
            <div className="flex-1 min-h-[200px] px-3 pt-3 flex flex-col">
                {loading ? (
                    <div className="py-10 flex justify-center"><Icons.Loader2 size={20} className="animate-spin text-gray-500" /></div>
                ) : matching.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-gray-500">{emptyText}</p>
                ) : (
                    // The rounded card scrolls inside itself, so its corners stay put.
                    <div data-share-list className="flex-1 min-h-0 overflow-y-auto no-scrollbar rounded-xl bg-white/5 border border-white/5" aria-label="All people">
                        {matching.map(p => <PersonRow key={p.user.id} person={p} selected={selected.has(p.user.id)} onTap={togglePerson} />)}
                    </div>
                )}
            </div>
            {sendBar}
        </>
    );

    const appsView = (
        <>
            <SheetHeader title={VIEW_TITLES.apps} onBack={backToMain} onClose={onClose} />
            <div className="pt-2 min-h-0 flex flex-col"><AppsSheet post={post} profile={profile} feed={feed} url={url} title={title} onNotice={showNotice} /></div>
        </>
    );

    const qrView = (
        <>
            <SheetHeader title={VIEW_TITLES.qr} onBack={backToMain} onClose={onClose} />
            {who && (
                <QrSheet
                    who={who}
                    url={url}
                    kind={feed ? 'feed' : profile ? 'profile' : 'post'}
                    post={feed || profile || !post ? undefined : post.videoUrl ? 'video' : post.imageUrl || post.images?.length ? 'photo' : 'text'}
                    photo={qrPhoto}
                    photoKey={qrPhotoKey}
                    fileName={`skyreels-qr-${(feed ? feed.uri.split('/').pop() : profile ? profile.handle : (post?.uri || '').split('/').pop()) || 'share'}.png`}
                    onNotice={showNotice}
                />
            )}
        </>
    );

    return (
        <div
            className="sheet-place absolute inset-0 z-[920] flex items-end justify-center pointer-events-none"
            style={{ paddingBottom: keyboard, transition: `padding-bottom 250ms ${EASE}` }}
        >
            <style>{SLIDE_KEYFRAMES}</style>
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={view === 'main' ? title : VIEW_TITLES[view]}
                className={`sheet relative w-full md:max-w-md bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col overflow-hidden`}
                style={{ maxHeight: keyboard ? `calc(100% - 24px)` : 'calc(100dvh - 70px - var(--sat))' }}
            >
                <SheetGrip space={32} />
                <div ref={bodyRef} className="flex flex-col min-h-0">
                    <div
                        key={view}
                       
                        className={`flex flex-col min-h-0 ${view === 'list' ? 'h-[calc(100dvh-110px-var(--sat))]' : ''}`}
                        style={slideFrom ? { animation: `share-from-${slideFrom} ${SLIDE_MS}ms ${EASE}` } : undefined}
                    >
                        {view === 'main' ? mainView : view === 'list' ? listView : view === 'apps' ? appsView : qrView}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ShareDrawer;
