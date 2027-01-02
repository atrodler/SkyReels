import { SheetGrip } from '../shared/SheetGrip';
import { requireAccount } from '../../services/signIn';
import { avatarOr } from '../../utils/defaultAvatar';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackState } from '../../hooks/useBackState';
import { Icons, linkifyText } from '../../constants';
import { User, Feed } from '../../types';
import { useAppActions } from '../../store/appContext';
import { getFeedDetails, getListPage, likeFeed, unlikeFeed } from '../../services/atp';
import { describeFeed, feedServiceName, FeedRule, FeedSource } from '../../utils/feedRules';
import { SharedFeed } from '../../utils/share';
import { useStoreSetters } from '../../store/useAppStore';
import { isDesktop } from '../../utils/desktop';

/** The feed details drawer, design "H2" (owner 2026-12-07, `docs/history/design/feed-info/options-3.png`)
 *  with the flow of round 8 "B · M3" (`options-8.png`): header (photo, name, creator, ❤️ with its
 *  likes) → description → Status · Created · Made with → "How it works", closed until "Show details":
 *  a sentence, then Sources ↓ Includes ↓ Excludes ↓ Order, each a box with its small title outside,
 *  top left, and the arrow centred between boxes. Rules that apply to only one source carry a line
 *  of that source's colour (the source has a dot of it). Chips are packed so no row leaves room
 *  another chip would fit in. Anything with more to say has a › and opens a view of the same sheet
 *  (a list's accounts, the words a rule looks for, an explanation) → Save · Pin · Share · Report. */
interface FeedInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  feed: Feed | null;
  /** The account's saved feeds (to show Saved / Pinned). */
  savedFeeds?: Feed[];
  onCreatorClick?: (actor: string) => void;
  onToggleSave?: (feedUri: string) => void | Promise<void>;
  onTogglePin?: (feedUri: string) => void | Promise<void>;
  /** Opens the Share drawer for this feed. */
  onShare?: (feed: SharedFeed) => void;
  /** Opens another feed's details (a feed this one reads from). */
  onOpenFeed?: (uri: string) => void;
}

type Details = Awaited<ReturnType<typeof getFeedDetails>>;
/** A view of the sheet besides the main one: a list's accounts ('in' read by the feed, 'out' left
 *  out), the words of a rule, or a short explanation. */
type SubView =
  | { id: string; kind: 'list'; uri: string; mode: 'in' | 'out' }
  | { id: string; kind: 'words'; rule: FeedRule }
  | { id: string; kind: 'info'; icon: string; title: string; text: string; quote?: string };

/** How the drawer looked when something took the user out of it (a profile, another feed, the
 *  report sheet): kept on the feed object the back history holds, so back shows it as it was. */
interface LeftUi { showDetails: boolean; view: SubView | null; scroll: number; like: { uri?: string; count: number } | null }
const LEFT_UI = '__feedInfoUi';
/** The feed object, with where the drawer was left kept on it (see `leaving`). */
type FeedWithUi = Feed & { [LEFT_UI]?: LeftUi };
/** Details already read, so a return shows them at once (and at the same height). */
const detailsCache = new Map<string, Awaited<ReturnType<typeof getFeedDetails>>>();

const SLIDE_MS = 260;
/** The sheet's top edge following a change of height (a view, a list loading, Show details). */
const RESIZE_MS = 300;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SLIDE_KEYFRAMES = `@keyframes feed-view-from-right{from{transform:translateX(16%);opacity:0}to{transform:none;opacity:1}}
@keyframes feed-view-from-left{from{transform:translateX(-16%);opacity:0}to{transform:none;opacity:1}}`;
/** Bottom room under the last row: the same in every view and in the Share drawer. */
const BOTTOM = 'pb-[calc(16px+env(safe-area-inset-bottom))]';
/** One colour per group of sources that has rules of its own (round 8, "M3"). */
const SOURCE_COLORS = ['#60a5fa', '#fbbf24', '#34d399', '#f472b6', '#a78bfa', '#22d3ee'];
/** Above this many words / accounts a view gets a search field. */
const SEARCH_FROM = 12;
const CHIP_GAP = 4;

const monthYear = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—';
};
const fmt = (n?: number) => (n ?? 0).toLocaleString('en-US');
const shortPeriod = (p?: string) => (p ? p.replace(/^last /, '') : undefined);

const Icon: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size = 12, className = '' }) => {
  const I = Icons[name] || Icons.Circle;
  return <I size={size} className={className} />;
};

/** One rule or source. `dot`: the source's colour; `edge`: a rule that applies only to that source. */
const Chip: React.FC<{
  icon: string; label: string; extra?: string; img?: string; round?: boolean;
  edge?: string; onOpen?: () => void; data?: Record<string, string>;
}> = ({ icon, label, extra, img, round, edge, onOpen, data }) => {
  const cls = 'h-[26px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1 max-w-full';
  const style = edge ? { boxShadow: `inset 2px 0 0 ${edge}` } : undefined;
  const content = (
    <>
      {img
        ? <img src={img} alt="" className={`w-4 h-4 object-cover shrink-0 ${round ? 'rounded-full' : 'rounded'}`} />
        : <Icon name={icon} className="text-gray-400 shrink-0" />}
      <span className="truncate">{label}</span>
      {extra && <span className="text-gray-400 font-medium shrink-0">{extra}</span>}
      {onOpen && <Icons.ChevronRight size={12} className="text-gray-500 shrink-0 -mr-0.5" />}
    </>
  );
  const body = content;
  const mark = edge ? { 'data-feed-mark': edge } : undefined;
  return onOpen
    ? <button type="button" onClick={onOpen} className={`${cls} active:bg-white/20 no-drag`} style={style} {...data} {...mark}>{body}</button>
    : <span className={cls} style={style} {...data} {...mark}>{body}</span>;
};

/** Chips in rows, each placed in the first row with room for it (owner 2026-12-07: no row keeps a
 *  gap another chip fits in). Only their order changes (CSS `order`), never their size. */
const Packed: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<number[]>([]);
  const layout = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const room = el.clientWidth;
    const used: number[] = [];
    const next = (Array.from(el.children) as HTMLElement[]).map(k => {
      const w = k.offsetWidth;
      let r = used.findIndex(u => u + CHIP_GAP + w <= room);
      if (r < 0) { used.push(w); r = used.length - 1; } else used[r] += CHIP_GAP + w;
      return r;
    });
    setRows(prev => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
  }, []);
  useLayoutEffect(layout);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => layout());
    ro.observe(el);
    (Array.from(el.children) as Element[]).forEach(k => ro.observe(k));
    return () => ro.disconnect();
  }, [layout, React.Children.count(children)]);
  return (
    <div ref={ref} className="flex flex-wrap gap-1">
      {React.Children.toArray(children).map((c, i) => <div key={i} className="max-w-full flex" style={{ order: rows[i] ?? 0 }}>{c}</div>)}
    </div>
  );
};

/** A step of the flow: its small title outside the box, top left; the arrow centred above it. */
const Step: React.FC<{ title: string; first?: boolean; children: React.ReactNode }> = ({ title, first, children }) => (
  <div data-feed-step={title}>
    <div className="relative h-4 mb-0.5 px-1 flex items-end text-[8.5px] font-bold text-gray-500 uppercase tracking-widest">
      {title}
      {!first && <Icons.ArrowDown size={12} className="absolute left-1/2 -translate-x-1/2 top-0 text-gray-500" />}
    </div>
    <div className="rounded-lg bg-black/20 p-1.5"><Packed>{children}</Packed></div>
  </div>
);

/** ← title × at the top of a view. */
const PaneHeader: React.FC<{ title: string; onBack: () => void; onClose: () => void }> = ({ title, onBack, onClose }) => (
  <div className="flex items-center gap-2 h-[30px] px-5 mb-2.5 shrink-0">
    <button type="button" onClick={onBack} aria-label="Back" className="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400 active:scale-90"><Icons.ChevronLeft size={15} /></button>
    <h2 className="flex-1 text-[13px] font-bold text-white truncate">{title}</h2>
    <button type="button" onClick={onClose} aria-label="Close" className="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400 active:scale-90"><Icons.X size={13} /></button>
  </div>
);

const SearchField: React.FC<{ value: string; onChange: (v: string) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="relative">
    <Icons.Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={label}
      aria-label={label}
      className="w-full h-9 rounded-xl bg-black/25 border border-white/5 pl-8 pr-3 text-[12.5px] text-white placeholder:text-gray-500 outline-none focus:border-white/15"
    />
  </div>
);

/** The words (or labels, or raw pattern) a rule looks for, with a search when there are many. */
const WordsPane: React.FC<{ rule: FeedRule; feed: { name?: string; avatar?: string; creatorHandle?: string }; onBack: () => void; onClose: () => void }> = ({ rule, feed, onBack, onClose }) => {
  const [q, setQ] = useState('');
  const words = rule.words || [];
  const isLabels = rule.icon === 'Tag';
  const shown = q.trim() ? words.filter(w => w.toLowerCase().includes(q.trim().toLowerCase())) : words;
  const what = isLabels ? 'labels' : rule.pattern != null ? 'pattern' : 'words';
  const text = rule.side === 'only'
    ? (rule.pattern != null ? 'Posts must match this pattern.' : 'Posts must say at least one of these.')
    : isLabels ? 'Posts with any of these labels are left out.'
      : rule.pattern != null ? 'Posts that match this pattern are left out.' : 'Posts that say any of these are left out.';
  return (
    <div className="flex flex-col min-h-0 flex-1" data-feed-words-view={rule.side}>
      <PaneHeader title={isLabels ? 'Labels' : rule.pattern != null ? 'Text pattern' : 'Matching words'} onBack={onBack} onClose={onClose} />
      <div className={`min-h-0 flex-1 px-5 ${BOTTOM} flex flex-col gap-2.5`}>
        {/* the same card as a list's: picture, name, how many, who made it */}
        <div className="rounded-xl bg-white/5 border border-white/5 p-3 flex items-center gap-3 shrink-0">
          {feed.avatar
            ? <img src={feed.avatar} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
            : <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center text-gray-300 shrink-0"><Icon name={rule.icon} size={20} /></div>}
          <div className="min-w-0">
            <div className="text-[15px] font-black text-white truncate">{feed.name}</div>
            <div className="text-[11px] text-gray-400 truncate">{rule.pattern == null ? `${fmt(words.length)} ${what} · ` : ''}by <span className="text-blue-400">@{feed.creatorHandle}</span></div>
          </div>
        </div>
        <p className="text-[10.5px] text-gray-500 px-1 leading-snug shrink-0">
          {text}{rule.where ? <> Looks in <span className="text-gray-300 font-bold">{rule.where}</span>.</> : null}
        </p>
        {rule.pattern != null ? (
          <div className="min-h-0 overflow-y-auto no-scrollbar rounded-xl bg-white/5 border border-white/5 p-3 font-mono text-[11px] text-gray-200 break-all">{rule.pattern}</div>
        ) : (
          <>
            {words.length > SEARCH_FROM && <div className="shrink-0"><SearchField value={q} onChange={setQ} label="Find a word" /></div>}
            {/* the box scrolls inside itself, so its rounded corners stay (owner 2026-12-07) */}
            <div className="min-h-0 overflow-y-auto no-scrollbar rounded-xl bg-white/5 border border-white/5" data-feed-scroll-box>
              <div className="p-2 flex flex-wrap gap-1">
                {shown.map((w, i) => <span key={i} className="h-[24px] px-2 rounded-md bg-white/10 text-[11px] font-bold text-white flex items-center max-w-full"><span className="truncate">{w}</span></span>)}
                {!shown.length && <span className="px-1 py-1 text-[11.5px] text-gray-500">No word matches “{q}”</span>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/** A short explanation (All of Bluesky, a pinned post, "Listens to Show more / less"...). */
const InfoPane: React.FC<{ view: Extract<SubView, { kind: 'info' }>; onBack: () => void; onClose: () => void }> = ({ view, onBack, onClose }) => (
  <div className="flex flex-col min-h-0 flex-1" data-feed-info-view>
    <PaneHeader title={view.title} onBack={onBack} onClose={onClose} />
    <div className={`min-h-0 overflow-y-auto no-scrollbar px-5 ${BOTTOM} flex flex-col gap-2.5`}>
      <div className="rounded-xl bg-white/5 border border-white/5 p-3 flex gap-3">
        <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-gray-200 shrink-0"><Icon name={view.icon} size={17} /></div>
        <div className="min-w-0 flex flex-col gap-1.5">
          {view.quote && <p className="text-[12.5px] text-white font-bold leading-snug">{view.quote}</p>}
          <p className="text-[12px] text-gray-300 leading-snug">{view.text}</p>
        </div>
      </div>
    </div>
  </div>
);

/** A list's accounts, as a view of the same sheet, with a search when it is long. */
const ListPane: React.FC<{ view: Extract<SubView, { kind: 'list' }>; onBack: () => void; onClose: () => void; onUserClick: (u: User) => void }> = ({ view, onBack, onClose, onUserClick }) => {
  const [page, setPage] = useState<{ list: Awaited<ReturnType<typeof getListPage>>['list']; members: User[]; cursor?: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [q, setQ] = useState('');
  const load = useCallback(() => {
    setFailed(false);
    getListPage(view.uri).then(setPage).catch(() => setFailed(true));
  }, [view.uri]);
  useEffect(() => { load(); }, [load]);
  const more = async () => {
    if (!page?.cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await getListPage(view.uri, page.cursor);
      setPage(p => p && ({ ...p, members: [...p.members, ...next.members], cursor: next.cursor }));
    } catch { /* tried again on the next scroll */ }
    setLoadingMore(false);
  };
  const needle = q.trim().toLowerCase().replace(/^@/, '');
  const members = page ? (needle ? page.members.filter(u => `${u.displayName || ''} ${u.handle}`.toLowerCase().includes(needle)) : page.members) : [];
  // A search reads the rest of the list as it goes, so it finds accounts not loaded yet.
  useEffect(() => { if (needle && page?.cursor && !loadingMore && members.length < 20) more(); }, [needle, page?.cursor, loadingMore, members.length]);
  const searchable = !!page && ((page.list.count ?? 0) > SEARCH_FROM || page.members.length > SEARCH_FROM);
  return (
    <div className="flex flex-col min-h-0 flex-1" data-feed-list-view>
      <PaneHeader title="List" onBack={onBack} onClose={onClose} />
      <div className={`min-h-0 flex-1 px-5 ${BOTTOM} flex flex-col gap-2.5`}>
        {failed ? (
          <div className="py-10 flex flex-col items-center gap-3 text-[12.5px] text-gray-400">Couldn't load this list<button type="button" onClick={load} className="h-9 px-4 rounded-xl bg-white/10 text-white font-bold text-[12px]">Try again</button></div>
        ) : !page ? (
          <div className="py-12 flex justify-center"><Icons.Loader2 size={20} className="animate-spin text-gray-500" /></div>
        ) : (
          <>
            <div className="rounded-xl bg-white/5 border border-white/5 p-3 flex items-center gap-3 shrink-0">
              {page.list.avatar
                ? <img src={page.list.avatar} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                : <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center text-gray-300 shrink-0"><Icons.Users size={20} /></div>}
              <div className="min-w-0">
                <div className="text-[15px] font-black text-white truncate">{page.list.name || 'A list of accounts'}</div>
                <div className="text-[11px] text-gray-400 truncate">{page.list.count != null ? `${fmt(page.list.count)} accounts · ` : ''}by <span className="text-blue-400">@{page.list.creatorHandle}</span></div>
              </div>
            </div>
            <p className="text-[10.5px] text-gray-500 px-1 shrink-0">{view.mode === 'in' ? 'The feed reads the posts of every account in this list.' : 'The feed leaves out every account in this list.'}</p>
            {searchable && <div className="shrink-0"><SearchField value={q} onChange={setQ} label="Find an account" /></div>}
            {members.length > 0 && (
              <div
                className="min-h-0 overflow-y-auto no-scrollbar rounded-xl bg-white/5 border border-white/5"
                data-feed-scroll-box
                onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 300) more(); }}
              >
                {members.map(u => (
                  <button key={u.id} type="button" data-feed-list-member onClick={() => onUserClick(u)} className="far-row w-full flex items-center gap-3 px-3 py-2 border-b border-white/5 last:border-0 text-left active:bg-white/5">
                    {u.avatarUrl ? <img src={u.avatarUrl} alt="" className="w-[34px] h-[34px] rounded-full object-cover shrink-0" /> : <div className="w-[34px] h-[34px] rounded-full bg-white/10 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold text-white truncate">{u.displayName || u.handle}</div>
                      <div className="text-[10.5px] text-gray-500 truncate">@{u.handle}</div>
                    </div>
                    <Icons.ChevronRight size={14} className="text-gray-600 shrink-0" />
                  </button>
                ))}
                {page.cursor && <div className="py-3 flex justify-center"><Icons.Loader2 size={16} className={`animate-spin text-gray-500 ${loadingMore ? '' : 'opacity-0'}`} /></div>}
              </div>
            )}
            {needle && !members.length && !page.cursor && <p className="text-[11.5px] text-gray-500 px-1">No account matches “{q}”</p>}
          </>
        )}
      </div>
    </div>
  );
};

const FeedInfoModal: React.FC<FeedInfoModalProps> = ({ isOpen, onClose, feed, savedFeeds = [], onCreatorClick, onToggleSave, onTogglePin, onShare, onOpenFeed }) => {
  const { openHashtag } = useAppActions();
  const { setReportTarget } = useStoreSetters();
  const [isRendered, setIsRendered] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [like, setLike] = useState<{ uri?: string; count: number } | null>(null);
  const [savedOverride, setSavedOverride] = useState<{ saved: boolean; pinned: boolean } | null>(null);
  const [view, setView] = useState<SubView | null>(null);
  const [slideFrom, setSlideFrom] = useState<'left' | 'right' | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const isAnimatingRef = useRef(false);
  isAnimatingRef.current = isAnimating;
  const shownUri = useRef<string | null>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef<number | null>(null);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    if (isOpen) setIsRendered(true);
    else {
      setIsAnimating(false);
      timeout = setTimeout(() => {
        setIsRendered(false);
        setShowDetails(false);
        setView(null); setSlideFrom(null);
      }, 400);
    }
    return () => clearTimeout(timeout);
  }, [isOpen]);
  useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);

  /** Changes the sheet's view: the content slides sideways and the height follows (as in Share). */
  const goTo = useCallback((next: SubView | null) => {
    setView(prev => {
      if ((prev?.id ?? null) === (next?.id ?? null)) return prev;
      setSlideFrom(next ? 'right' : 'left');
      return next;
    });
  }, []);
  const backToMain = useCallback(() => goTo(null), [goTo]);
  // When the sheet's height changes, its top edge slides to the new place. Only a transform moves
  // (on a wrapper, so the drag's own transform is untouched): animating the height made every frame
  // lay the sheet out again and the views felt slow (owner 2026-12-07). Taller: the new height at
  // once, starting lower (its bottom below the screen). Shorter: the old height kept while it slides
  // down, then the new one in the same frame. Phones only: on big screens it grows from its middle (useSheetResize).
  useEffect(() => {
    const el = drawerRef.current, wrap = sheetRef.current;
    if (!isRendered || !el || !wrap || typeof ResizeObserver === 'undefined' || typeof wrap.animate !== 'function') return;
    let last = el.offsetHeight;
    let busy = false;
    const ro = new ResizeObserver(() => {
      if (busy) return;
      const to = el.offsetHeight, from = last;
      last = to;
      if (!isAnimatingRef.current || Math.abs(to - from) < 2 || isDesktop()) return;
      busy = true;
      const done = () => { busy = false; last = el.offsetHeight; };
      if (to > from) {
        const anim = wrap.animate([{ transform: `translateY(${to - from}px)` }, { transform: 'translateY(0)' }], { duration: RESIZE_MS, easing: EASE });
        anim.onfinish = done; anim.oncancel = done;
      } else {
        el.style.height = `${from}px`;
        const anim = wrap.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${from - to}px)` }], { duration: RESIZE_MS, easing: EASE, fill: 'forwards' });
        const end = () => { el.style.height = ''; anim.cancel(); done(); };
        anim.onfinish = end;
      }
    });
    ro.observe(el);
    return () => { ro.disconnect(); el.style.height = ''; wrap.getAnimations().forEach(a => a.cancel()); };
  }, [isRendered]);

  // Pulling it down closes it from the main view and goes back to it from a list.
  useSheetDrag(drawerRef, isRendered && !!feed, view ? backToMain : onClose, !!view);
  useBackState<SubView | null>('feedSub', { kind: 'overlay', key: view?.id ?? '', value: view, restore: (v) => goTo(v ?? null) });
  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); goTo(null); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [view, goTo]);

  // Read everything about this feed when it opens (status, record with its rules, names of what they use).
  useEffect(() => {
    if (!isOpen || !feed?.uri || shownUri.current === feed.uri) return;
    shownUri.current = feed.uri;
    const left: LeftUi | undefined = (feed as FeedWithUi)[LEFT_UI];
    if (left) delete (feed as FeedWithUi)[LEFT_UI];
    setDetails(detailsCache.get(feed.uri) ?? null); setDetailsFailed(false);
    setLike(left?.like ?? null); setShowDetails(!!left?.showDetails); setView(left?.view ?? null); setSlideFrom(null);
    pendingScroll.current = left?.scroll || null;
    let alive = true;
    getFeedDetails(feed.uri)
      .then(d => { detailsCache.set(feed.uri, d); if (alive && shownUri.current === feed.uri) setDetails(d); })
      .catch(() => { if (alive && shownUri.current === feed.uri) setDetailsFailed(true); });
    return () => { alive = false; };
  }, [isOpen, feed?.uri]);
  useEffect(() => { if (!isOpen) shownUri.current = null; }, [isOpen]);
  // Back to where it was scrolled, once its content is there.
  useLayoutEffect(() => {
    const el = mainScrollRef.current;
    if (pendingScroll.current == null || view || !el || (showDetails && !details)) return;
    el.scrollTop = pendingScroll.current;
    pendingScroll.current = null;
  });

  // A save/pin shows at once; the real list replaces it when it comes back.
  useEffect(() => { setSavedOverride(null); }, [savedFeeds]);

  if (!isRendered || !feed) return null;

  const f = { ...feed, ...(details?.feed || {}) };
  const likeUri = like ? like.uri : f.viewerState?.like;
  const likeCount = like ? like.count : Number(f.likeCount ?? f.subscribers ?? 0) || 0;
  const savedItem = savedFeeds.find(s => s.uri === f.uri);
  const isSaved = savedOverride ? savedOverride.saved : !!savedItem;
  const isPinned = savedOverride ? savedOverride.pinned : !!savedItem?.viewerState?.isPinned;
  const rules = details ? describeFeed(details.record, details.look) : null;
  const service = details || f.serviceDid ? feedServiceName(f.serviceDid) : '…';
  const FallbackIcon = Icons[f.icon as string] || Icons.Hash;

  const status = !details
    ? { label: detailsFailed ? 'Unknown' : '…', cls: 'text-gray-400' }
    : details.isValid === false ? { label: 'Broken', cls: 'text-amber-400' }
      : details.isOnline ? { label: '● Online', cls: 'text-green-400' } : { label: '● Offline', cls: 'text-red-400' };
  const created = monthYear((details?.record?.createdAt || f.created) as string | undefined);

  const toggleLike = async () => {
    if (!requireAccount('like')) return;
    if (!f.cid && !likeUri) return;
    const before = { uri: likeUri, count: likeCount };
    if (likeUri) {
      setLike({ uri: undefined, count: Math.max(0, likeCount - 1) });
      try { await unlikeFeed(likeUri); } catch { setLike(before); }
    } else {
      setLike({ uri: 'pending', count: likeCount + 1 });
      try { const uri = await likeFeed(f.uri, f.cid!); setLike(l => ({ uri, count: l?.count ?? likeCount + 1 })); }
      catch { setLike(before); }
    }
  };
  const toggleSave = () => { if (!requireAccount('feeds')) return; setSavedOverride({ saved: !isSaved, pinned: isSaved ? false : isPinned }); onToggleSave?.(f.uri); };
  const togglePin = () => { if (!requireAccount('feeds')) return; setSavedOverride({ saved: true, pinned: !isPinned }); onTogglePin?.(f.uri); };
  const share = () => onShare?.({ uri: f.uri, name: f.name!, avatar: f.avatar, creatorHandle: f.creatorHandle, creatorDid: f.creatorDid });
  /** Before something takes the user out of the drawer: back will show it as it is now. */
  const leaving = () => {
    if (feed) (feed as FeedWithUi)[LEFT_UI] = { showDetails, view, scroll: mainScrollRef.current?.scrollTop ?? 0, like };
  };
  const openCreator = (actor: string) => { leaving(); onCreatorClick?.(actor); };
  const openFeed = onOpenFeed && ((uri: string) => { leaving(); onOpenFeed(uri); });
  const report = () => {
    if (!requireAccount('moderate')) return;
    leaving();
    setReportTarget({
      kind: 'feed',
      subject: { kind: 'record', uri: f.uri, cid: f.cid! },
      collection: 'app.bsky.feed.generator',
      preview: { name: f.name!, avatarUrl: f.avatar },
    });
    onClose();
  };
  const openList = (uri: string, mode: 'in' | 'out') => goTo({ id: `list:${mode}:${uri}`, kind: 'list', uri, mode });
  const openInfo = (icon: string, title: string, text: string, quote?: string) => goTo({ id: `info:${title}:${quote || ''}`, kind: 'info', icon, title, text, quote });
  const openSource = (s: FeedSource): (() => void) | undefined => {
    if (s.kind === 'list' && s.uri) return () => openList(s.uri!, 'in');
    if ((s.kind === 'account' || s.kind === 'followers' || s.kind === 'likes') && s.did) return () => openCreator(s.did!);
    if (s.kind === 'feed' && s.uri && openFeed) return () => openFeed(s.uri!);
    if (s.kind === 'everything') return () => openInfo('Globe', 'All of Bluesky',
      `Every new post published on the network, from Bluesky's servers and any other one${s.period ? `, from the ${s.period}` : ''}. The rules below decide which of them the feed shows.`);
    if (s.kind === 'post') return () => openInfo('Pin', 'Pinned post', 'This post is always in the feed, whatever the rules say.', s.label.startsWith('“') ? s.label : undefined);
    return undefined;
  };

  // Facts about the feed itself, said only when they are true; each opens its explanation.
  const also: { icon: string; title: string; text: string }[] = [];
  if (details && f.acceptsInteractions) also.push({ icon: 'ThumbsUp', title: 'Listens to “Show more / less like this”', text: 'In a post’s menu (⋯), those buttons tell this feed what you want to see more or less of.' });
  if (details && String(f.contentMode || '').endsWith('contentModeVideo')) also.push({ icon: 'Clapperboard', title: 'Videos only', text: 'It only shows posts with a video.' });
  if (details && f.labels?.length) also.push({ icon: 'Tag', title: `Labeled: ${f.labels.join(', ')}`, text: 'A moderation service put this label on the feed itself.' });
  const alsoRows = also.length ? (
    <div className="border-t border-white/5" data-feed-also>
      {also.map(a => (
        <button key={a.icon} type="button" onClick={() => openInfo(a.icon, a.title, a.text)} className="w-full px-3 py-2 flex items-center gap-2 text-left border-b border-white/5 last:border-0 active:bg-white/5 no-drag">
          <Icon name={a.icon} className="text-gray-400 shrink-0" />
          <span className="text-[10.5px] text-gray-400 flex-1 min-w-0 truncate">{a.title}</span>
          <Icons.ChevronRight size={12} className="text-gray-500 shrink-0" />
        </button>
      ))}
    </div>
  ) : null;

  /** A rule's chip: words, labels and lists open their view; `edge` marks a rule of one source. */
  const ruleChip = (r: FeedRule, edge?: string) => {
    const data = { 'data-feed-rule': r.side };
    if (r.pattern != null) return <Chip key={r.key} icon={r.icon} label={r.label} edge={edge} data={{ ...data, 'data-feed-words': r.side }} onOpen={() => goTo({ id: `words:${r.key}`, kind: 'words', rule: r })} />;
    if (r.words?.length) return <Chip key={r.key} icon={r.icon} label={r.label} extra={fmt(r.words.length)} edge={edge} data={{ ...data, 'data-feed-words': r.side }} onOpen={() => goTo({ id: `words:${r.key}`, kind: 'words', rule: r })} />;
    if (r.uri) return <Chip key={r.key} icon="Users" label={r.label} extra={r.count != null ? fmt(r.count) : undefined} edge={edge} data={{ ...data, 'data-feed-source': 'list-out' }} onOpen={() => openList(r.uri!, 'out')} />;
    return <Chip key={r.key} icon={r.icon} label={r.label} edge={edge} data={data} />;
  };
  const sourceChip = (s: FeedSource, key: React.Key, edge?: string) => {
    const pinned = s.kind === 'post';
    const extra = s.kind === 'list' && s.count != null ? fmt(s.count) : s.kind === 'feed' || s.kind === 'tag' ? shortPeriod(s.period) : undefined;
    return <Chip key={key} icon={pinned ? 'Pin' : s.icon} label={pinned ? 'Pinned post' : s.label} extra={extra} img={s.avatar} round={s.kind === 'account'} edge={edge} onOpen={openSource(s)} data={{ 'data-feed-source': s.kind }} />;
  };

  // Groups of sources with rules of their own get a colour: a line on the left of their sources and rules.
  const colored = rules ? rules.branches.filter(b => b.only.length || b.out.length) : [];
  const colorOf = (i: number) => SOURCE_COLORS[i % SOURCE_COLORS.length];
  const includes = rules ? [...rules.only.map(r => ruleChip(r)), ...colored.flatMap((b, i) => b.only.map(r => ruleChip(r, colorOf(i))))] : [];
  const excludes = rules ? [...rules.out.map(r => ruleChip(r)), ...colored.flatMap((b, i) => b.out.map(r => ruleChip(r, colorOf(i))))] : [];
  const sourceCount = rules ? rules.branches.reduce((n, b) => n + b.sources.length, 0) : 0;
  const orderChip = rules?.order && <Chip icon={rules.order.icon} label={rules.order.label} />;

  const flow = rules && !rules.private && (
    <>
      <div className="space-y-1.5 p-2.5 pt-2">
        <Step title={`Sources · ${sourceCount}`} first>
          {rules.branches.flatMap((b, i) => {
            const c = colored.indexOf(b);
            return b.sources.map((s, k) => sourceChip(s, `${i}:${k}`, c >= 0 ? colorOf(c) : undefined));
          })}
        </Step>
        {includes.length > 0 && <Step title="Includes">{includes}</Step>}
        {excludes.length > 0 && <Step title="Excludes">{excludes}</Step>}
        {orderChip && <Step title="Order">{orderChip}</Step>}
      </div>
      {rules.sentence && <p className="px-3.5 pb-2.5 -mt-0.5 text-[10.5px] text-gray-500 leading-snug" data-feed-summary>{rules.sentence}</p>}
      {alsoRows}
    </>
  );

  const privateRules = rules?.private && (
    <>
      <div className="p-3 flex gap-3">
        <Icons.Lock size={15} className="text-gray-400 mt-0.5 shrink-0" />
        <p className="text-[12.5px] text-gray-300 leading-snug">{rules.order
          ? `${service} doesn't publish how it picks posts. Only its order is public.`
          : 'Its rules aren\'t public: only the people who made it know how it picks posts.'}</p>
      </div>
      {orderChip && <div className="px-2.5 pb-2.5"><Step title="Order" first>{orderChip}</Step></div>}
      {alsoRows}
    </>
  );

  // Home's Following feed (owner 2026-12-16, opened from My Feeds): not a feed generator, so only what is true
  // of it — no likes, save, pin, share or report.
  const followingView = (
    <div className={`min-h-0 overflow-y-auto no-scrollbar px-5 ${BOTTOM} flex flex-col gap-3.5`} data-following-info>
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0"><Icons.Users size={26} /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px] font-black text-white leading-tight truncate">Following</h2>
          <div className="text-[11px] text-gray-400 mt-1">Built in</div>
        </div>
      </div>
      <p className="text-[13px] text-gray-300 leading-relaxed">Posts and reposts from the people you follow. It can't be removed, moved or unpinned: it is always the first tab on Home.</p>
      <div className="rounded-xl bg-white/5 border border-white/5 flex divide-x divide-white/5" data-feed-stats>
        {[['Shows', 'People you follow'], ['Order', 'Time · Relevance'], ['Made by', 'Bluesky']].map(([l, v]) => (
          <div key={l} className="flex-1 min-w-0 flex flex-col items-center py-2 px-1">
            <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">{l}</span>
            <span className="text-[12px] font-black truncate max-w-full text-white">{v}</span>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-500 leading-snug px-1">Choose its order on Home: tap Following again at the top to switch between Time (newest first) and Relevance.</p>
    </div>
  );

  const mainView = (
    <div ref={mainScrollRef} className={`min-h-0 overflow-y-auto no-scrollbar px-5 ${BOTTOM} flex flex-col gap-3.5`}>
      {/* header */}
      <div className="flex items-center gap-3">
        {f.avatar
          ? <img src={f.avatar} alt="" className="w-14 h-14 rounded-2xl object-cover border border-white/10 shrink-0" />
          : <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white shrink-0"><FallbackIcon size={26} /></div>}
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px] font-black text-white leading-tight truncate">{f.name}</h2>
          <button data-feed-creator onClick={() => openCreator((f.creatorDid || f.creatorHandle)!)} className="flex items-center gap-1.5 mt-1 max-w-full min-w-0 active:opacity-60">
            <img src={avatarOr(f.creatorAvatar)} alt="" className="w-4 h-4 rounded-full shrink-0" />
            {f.creatorName && <span className="text-[11px] text-gray-300 font-bold truncate shrink">{f.creatorName}</span>}
            <span className="text-[11px] text-blue-400 truncate">@{f.creatorHandle}</span>
          </button>
        </div>
        <button
          data-feed-like
          aria-label={likeUri ? 'Unlike feed' : 'Like feed'}
          aria-pressed={!!likeUri}
          onClick={toggleLike}
          className={`w-11 h-11 rounded-full border flex flex-col items-center justify-center shrink-0 active:scale-90 transition-all ${likeUri ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-white/5 border-white/10 text-gray-200'}`}
        >
          <Icons.Heart size={15} className={likeUri ? 'fill-red-400' : ''} />
          <span className="text-[8.5px] font-bold leading-tight" data-feed-likes>{likeCount}</span>
        </button>
      </div>

      {f.description && <p className="text-[13px] text-gray-300 leading-relaxed">{linkifyText(f.description, openCreator, undefined, (tag) => openHashtag(tag))}</p>}

      {/* one row of facts */}
      <div className="rounded-xl bg-white/5 border border-white/5 flex divide-x divide-white/5" data-feed-stats>
        {[['Status', status.label, status.cls], ['Created', created, 'text-white'], ['Made with', service, 'text-white']].map(([l, v, cls]) => (
          <div key={l} className="flex-1 min-w-0 flex flex-col items-center py-2 px-1">
            <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">{l}</span>
            <span className={`text-[12.5px] font-black truncate max-w-full ${cls}`}>{v}</span>
          </div>
        ))}
      </div>

      {/* how it works */}
      <div>
        <button onClick={() => setShowDetails(v => !v)} aria-expanded={showDetails} className="w-full flex items-center justify-between px-1 h-6 no-drag">
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">How it works</span>
          <span className="flex items-center gap-1 text-[11px] font-bold text-gray-400">
            {showDetails ? 'Hide' : 'Show details'}
            <Icons.ChevronDown size={14} className={`transition-transform duration-300 ${showDetails ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {showDetails && (
          <div className="mt-1.5 rounded-xl bg-white/5 border border-white/5 overflow-hidden animate-slide-down" data-feed-details>
            {!details
              ? <p className="p-3 text-[12.5px] text-gray-400">{detailsFailed ? 'Couldn\'t load its details.' : 'Loading…'}</p>
              : rules?.private ? privateRules : flow}
          </div>
        )}
      </div>

      {/* actions */}
      <div className="flex gap-2 pt-1">
        <button onClick={toggleSave} className={`flex-1 h-11 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition-all ${isSaved ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>
          <Icons.Bookmark size={16} className={isSaved ? 'fill-black' : ''} />{isSaved ? 'Saved' : 'Save'}
        </button>
        <button onClick={togglePin} aria-pressed={isPinned} className={`flex-1 h-11 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition-all ${isPinned ? 'bg-blue-600 text-white' : 'bg-white/10 text-white'}`}>
          <Icons.Pin size={16} className={isPinned ? 'fill-white' : ''} />{isPinned ? 'Pinned' : 'Pin to Home'}
        </button>
        <button aria-label="Share feed" onClick={share} className="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center active:scale-90">
          <Icons.Share2 size={17} />
        </button>
        <button aria-label="Report feed" onClick={report} className="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-red-400 flex items-center justify-center active:scale-90">
          <Icons.Flag size={17} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="sheet-place absolute inset-0 z-[170] flex items-end justify-center pointer-events-none">
      <style>{SLIDE_KEYFRAMES}</style>
      <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div ref={sheetRef} className="w-full md:max-w-md flex flex-col pointer-events-none">
      <div ref={drawerRef} role="dialog" aria-label="Feed details" className={`sheet w-full md:max-w-md bg-[#0a0a0a]/70 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col max-h-[90vh] pt-8 desk:pt-4 overflow-hidden`}>
        <SheetGrip />
        <div ref={bodyRef} className="min-h-0 flex flex-col overflow-hidden">
          <div
            key={view?.id ?? 'main'}
            className="min-h-0 flex flex-col"
            style={slideFrom ? { animation: `feed-view-from-${slideFrom} ${SLIDE_MS}ms ${EASE}`, willChange: 'transform, opacity' } : undefined}
          >
            {!view ? (f.kind === 'following' ? followingView : mainView)
              : view.kind === 'list' ? <ListPane view={view} onBack={backToMain} onClose={onClose} onUserClick={u => openCreator(u.id)} />
                : view.kind === 'words' ? <WordsPane rule={view.rule} feed={{ name: f.name, avatar: f.avatar, creatorHandle: f.creatorHandle }} onBack={backToMain} onClose={onClose} />
                  : <InfoPane view={view} onBack={backToMain} onClose={onClose} />}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default FeedInfoModal;
