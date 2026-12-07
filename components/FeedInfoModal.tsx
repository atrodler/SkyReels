import React, { useEffect, useState, useRef } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { Icons, linkifyText } from '../constants';
import { getFeedDetails, likeFeed, unlikeFeed } from '../services/atp';
import { describeFeed, feedServiceName, FeedChip } from '../utils/feedRules';
import { useAppStore } from '../store/useAppStore';

/** The feed details drawer, design "H2" (owner 2026-12-07, `docs/design/feed-info/options-3.png`):
 *  header (photo, name, creator, ❤️ with its likes) → description → one row of facts
 *  (Status · Created · Made with) → "How it works", closed until "Show details", then
 *  everything at once (sentence, Sources → Keeps → Order, extras) → Save · Pin · Share · ⋯. */
interface FeedInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  feed: any;
  /** The account's saved feeds (to show Saved / Pinned). */
  savedFeeds?: any[];
  onCreatorClick?: (actor: string) => void;
  onToggleSave?: (feedUri: string) => void | Promise<void>;
  onTogglePin?: (feedUri: string) => void | Promise<void>;
}

type Details = Awaited<ReturnType<typeof getFeedDetails>>;

const monthYear = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—';
};

/** bsky.app link of a feed: /profile/{creator}/feed/{rkey}. */
export const feedLink = (feed: any) => {
  const parts = String(feed?.uri || '').split('/');
  const who = feed?.creatorHandle || parts[2];
  return `https://bsky.app/profile/${who}/feed/${parts[4] || ''}`;
};

const Chip: React.FC<{ chip: FeedChip }> = ({ chip }) => {
  const Icon = chip.icon ? (Icons as any)[chip.icon] : null;
  return (
    <span className="h-[24px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1 max-w-full">
      {Icon && <Icon size={11} className="text-gray-400 shrink-0" />}
      <span className="truncate">{chip.label}</span>
      {chip.note && <span className="text-gray-400 shrink-0">{chip.note}</span>}
    </span>
  );
};

const Step: React.FC<{ title: string; children: React.ReactNode; inline?: boolean }> = ({ title, children, inline }) => (
  <div className={`rounded-lg bg-black/20 p-2.5 ${inline ? 'flex items-center justify-between gap-3' : ''}`}>
    <div className={`text-[9.5px] font-bold text-gray-500 uppercase tracking-widest ${inline ? 'shrink-0' : 'mb-1.5'}`}>{title}</div>
    <div className={`flex flex-wrap gap-1 ${inline ? 'justify-end' : ''}`}>{children}</div>
  </div>
);

const Arrow = () => <div className="flex justify-center text-gray-600"><Icons.ArrowDown size={13} /></div>;

const FeedInfoModal: React.FC<FeedInfoModalProps> = ({ isOpen, onClose, feed, savedFeeds = [], onCreatorClick, onToggleSave, onTogglePin }) => {
  const { setReportTarget } = useAppStore();
  const [isRendered, setIsRendered] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [like, setLike] = useState<{ uri?: string; count: number } | null>(null);
  const [savedOverride, setSavedOverride] = useState<{ saved: boolean; pinned: boolean } | null>(null);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const shownUri = useRef<string | null>(null);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    if (isOpen) setIsRendered(true);
    else {
      setIsAnimating(false);
      timeout = setTimeout(() => {
        setIsRendered(false);
        setShowDetails(false);
        setIsMoreOpen(false);
      }, 400);
    }
    return () => clearTimeout(timeout);
  }, [isOpen]);
  useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
  useSheetDrag(drawerRef, isRendered && !!feed, onClose);

  // Read everything about this feed when it opens (status, record with its rules, source names).
  useEffect(() => {
    if (!isOpen || !feed?.uri || shownUri.current === feed.uri) return;
    shownUri.current = feed.uri;
    setDetails(null); setDetailsFailed(false); setLike(null); setShowDetails(false); setIsMoreOpen(false); setCopied(false);
    let alive = true;
    getFeedDetails(feed.uri)
      .then(d => { if (alive && shownUri.current === feed.uri) setDetails(d); })
      .catch(() => { if (alive && shownUri.current === feed.uri) setDetailsFailed(true); });
    return () => { alive = false; };
  }, [isOpen, feed?.uri]);
  useEffect(() => { if (!isOpen) shownUri.current = null; }, [isOpen]);

  // A save/pin shows at once; the real list replaces it when it comes back.
  useEffect(() => { setSavedOverride(null); }, [savedFeeds]);

  useEffect(() => {
    if (!isMoreOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setIsMoreOpen(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isMoreOpen]);

  if (!isRendered || !feed) return null;

  const f = { ...feed, ...(details?.feed || {}) };
  const likeUri = like ? like.uri : f.viewerState?.like;
  const likeCount = like ? like.count : Number(f.likeCount ?? f.subscribers ?? 0) || 0;
  const savedItem = savedFeeds.find(s => s.uri === f.uri);
  const isSaved = savedOverride ? savedOverride.saved : !!savedItem;
  const isPinned = savedOverride ? savedOverride.pinned : !!savedItem?.viewerState?.isPinned;
  const rules = details ? describeFeed(details.record, details.feedNames) : null;
  const FallbackIcon = (Icons as any)[f.icon] || Icons.Hash;

  const status = !details
    ? { label: detailsFailed ? 'Unknown' : '…', cls: 'text-gray-400' }
    : details.isValid === false ? { label: 'Broken', cls: 'text-amber-400' }
      : details.isOnline ? { label: '● Online', cls: 'text-green-400' } : { label: '● Offline', cls: 'text-red-400' };
  const created = monthYear(details?.record?.createdAt || f.created);
  const madeWith = details || f.serviceDid ? feedServiceName(f.serviceDid) : '…';

  const toggleLike = async () => {
    if (!f.cid && !likeUri) return;
    const before = { uri: likeUri, count: likeCount };
    if (likeUri) {
      setLike({ uri: undefined, count: Math.max(0, likeCount - 1) });
      try { await unlikeFeed(likeUri); } catch { setLike(before); }
    } else {
      setLike({ uri: 'pending', count: likeCount + 1 });
      try { const uri = await likeFeed(f.uri, f.cid); setLike(l => ({ uri, count: l?.count ?? likeCount + 1 })); }
      catch { setLike(before); }
    }
  };

  const toggleSave = () => {
    setSavedOverride({ saved: !isSaved, pinned: isSaved ? false : isPinned });
    onToggleSave?.(f.uri);
  };
  const togglePin = () => {
    setSavedOverride({ saved: true, pinned: !isPinned });
    onTogglePin?.(f.uri);
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(feedLink(f)); } catch { /* nothing to copy into */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = async () => {
    const url = feedLink(f);
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: f.name, url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    copyLink();
  };
  const report = () => {
    setIsMoreOpen(false);
    setReportTarget({
      kind: 'feed',
      subject: { kind: 'record', uri: f.uri, cid: f.cid },
      collection: 'app.bsky.feed.generator',
      preview: { name: f.name, avatarUrl: f.avatar },
    });
    onClose();
  };

  const extras: { icon: string; label: string }[] = details ? [
    { icon: 'ThumbsUp', label: f.acceptsInteractions ? 'Takes “show more / less”' : 'Doesn\'t take “show more / less”' },
    { icon: 'Clapperboard', label: String(f.contentMode || '').endsWith('contentModeVideo') ? 'Videos only' : 'Any kind of post' },
    { icon: 'Tag', label: f.labels?.length ? `Labels: ${f.labels.join(', ')}` : 'No labels' },
  ] : [];
  const Extras = () => (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-gray-500 px-3 py-2.5 border-t border-white/5" data-feed-extras>
      {extras.map(x => { const I = (Icons as any)[x.icon]; return <span key={x.icon} className="flex items-center gap-1">{I && <I size={11} />}{x.label}</span>; })}
    </div>
  );
  const [lead, ...tail] = (rules?.sentence || '').split(', ');

  return (
    <div className="absolute inset-0 z-[170] flex items-end justify-center pointer-events-none">
      <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div ref={drawerRef} role="dialog" aria-label="Feed details" className={`w-full max-w-md bg-[#0a0a0a]/70 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col max-h-[90vh]`}>
        <div className="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full pointer-events-none z-20" />
        <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-8 pb-[calc(20px+env(safe-area-inset-bottom))] flex flex-col gap-3.5">
          {/* header */}
          <div className="flex items-center gap-3">
            {f.avatar
              ? <img src={f.avatar} alt="" className="w-14 h-14 rounded-2xl object-cover border border-white/10 shrink-0" />
              : <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white shrink-0"><FallbackIcon size={26} /></div>}
            <div className="min-w-0 flex-1">
              <h2 className="text-[19px] font-black text-white leading-tight truncate">{f.name}</h2>
              <button data-feed-creator onClick={() => onCreatorClick?.(f.creatorDid || f.creatorHandle)} className="flex items-center gap-1.5 mt-1 max-w-full min-w-0 active:opacity-60">
                {f.creatorAvatar && <img src={f.creatorAvatar} alt="" className="w-4 h-4 rounded-full shrink-0" />}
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

          {f.description && <p className="text-[13px] text-gray-300 leading-relaxed">{linkifyText(f.description)}</p>}

          {/* one row of facts */}
          <div className="rounded-xl bg-white/5 border border-white/5 flex divide-x divide-white/5" data-feed-stats>
            {[['Status', status.label, status.cls], ['Created', created, 'text-white'], ['Made with', madeWith, 'text-white']].map(([l, v, cls]) => (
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
                {!details ? (
                  <p className="p-3 text-[12.5px] text-gray-400">{detailsFailed ? 'Couldn\'t load its details.' : 'Loading…'}</p>
                ) : rules?.private ? (
                  <>
                    <div className="p-3 flex gap-3">
                      <Icons.Lock size={15} className="text-gray-400 mt-0.5 shrink-0" />
                      <p className="text-[12.5px] text-gray-300 leading-snug">Its rules aren't public: only the people who made it know how it picks posts.</p>
                    </div>
                    <Extras />
                  </>
                ) : rules && (
                  <>
                    <p className="p-3 pb-0 text-[12.5px] text-gray-200 leading-snug"><b className="text-white">{lead}</b>{tail.length ? `, ${tail.join(', ')}` : ''}</p>
                    <div className="space-y-1.5 p-2.5">
                      {rules.sources.length > 0 && (
                        <Step title={`Sources · ${rules.sources.length}`}>{rules.sources.map((c, i) => <Chip key={i} chip={c} />)}</Step>
                      )}
                      {rules.keeps.length > 0 && (<><Arrow /><Step title="Keeps" inline>{rules.keeps.map((c, i) => <Chip key={i} chip={c} />)}</Step></>)}
                      {rules.order && (<><Arrow /><Step title="Order" inline><Chip chip={rules.order} /></Step></>)}
                    </div>
                    <Extras />
                  </>
                )}
              </div>
            )}
          </div>

          {/* actions */}
          <div className="relative flex gap-2 pt-1">
            <button onClick={toggleSave} className={`flex-1 h-11 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition-all ${isSaved ? 'bg-white/10 text-white' : 'bg-white text-black'}`}>
              <Icons.Bookmark size={16} className={isSaved ? 'fill-white' : ''} />{isSaved ? 'Saved' : 'Save'}
            </button>
            <button onClick={togglePin} aria-pressed={isPinned} className={`flex-1 h-11 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition-all ${isPinned ? 'bg-blue-600 text-white' : 'bg-white/10 text-white'}`}>
              <Icons.Pin size={16} className={isPinned ? 'fill-white' : ''} />{isPinned ? 'Pinned' : 'Pin to Home'}
            </button>
            <button aria-label="Share feed" onClick={share} className={`w-11 h-11 rounded-xl border flex items-center justify-center active:scale-90 transition-all ${copied ? 'bg-green-500/15 border-green-500/30 text-green-400' : 'bg-white/5 border-white/5 text-white'}`}>
              {copied ? <Icons.Check size={17} /> : <Icons.Share2 size={17} />}
            </button>
            <button aria-label="More" aria-expanded={isMoreOpen} onClick={() => setIsMoreOpen(v => !v)} className="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-gray-300 flex items-center justify-center active:scale-90">
              <Icons.Ellipsis size={17} />
            </button>
            {isMoreOpen && (
              <div role="menu" className="absolute right-0 bottom-[52px] w-[190px] rounded-xl bg-[#161616]/95 backdrop-blur-xl border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.6)] overflow-hidden animate-slide-up">
                <button role="menuitem" onClick={() => { copyLink(); setIsMoreOpen(false); }} className="w-full h-11 px-3.5 flex items-center gap-3 text-[13px] font-bold text-white active:bg-white/10">
                  <Icons.Link size={15} className="text-gray-400" />Copy link
                </button>
                <button role="menuitem" onClick={report} className="w-full h-11 px-3.5 flex items-center gap-3 text-[13px] font-bold text-red-400 border-t border-white/5 active:bg-white/10">
                  <Icons.Flag size={15} />Report feed
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FeedInfoModal;
