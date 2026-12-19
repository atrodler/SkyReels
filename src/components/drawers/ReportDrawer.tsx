import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { preferenceKeys, usePreferencesQuery, useSettingQuery } from '../../hooks/usePreferences';
import { BSKY_LABELER_DID, fetchLabelers } from '../../services/preferences';
import { submitReport } from '../../services/atp';
import {
    REPORT_CATEGORIES, OTHER_REASON, reasonForService, serviceAccepts,
    type ReportCategory, type ReportReason, type ReportTarget,
} from '../../utils/reportReasons';

/*
 * Report drawer (design "R1", compact, owner 2026-12-05; docs/history/design/report/):
 * Bluesky's 4 numbered steps on one glass sheet — category, reason, moderation
 * service, details + send. A chosen step folds into a line with "Change" and
 * the next one opens. Reasons are AT Protocol's (`utils/reportReasons.ts`).
 * Opened from anywhere with `setReportTarget` in the store.
 */

const DETAILS_MAX = 300;
const TITLES: Record<ReportTarget['kind'], string> = {
    post: 'Report post', account: 'Report account', message: 'Report message', list: 'Report list', feed: 'Report feed',
};
const QUESTION: Record<ReportTarget['kind'], string> = {
    post: 'Why should this post be reviewed?', account: 'Why should this account be reviewed?',
    message: 'Why should this message be reviewed?', list: 'Why should this list be reviewed?', feed: 'Why should this feed be reviewed?',
};

interface Service { did: string; name: string; handle: string; avatar?: string; reasonTypes?: string[] }

const StepHead: React.FC<{ n: number; text: string; state: 'now' | 'todo' }> = ({ n, text, state }) => (
    <div className={`flex items-center gap-2.5 ${state === 'todo' ? 'opacity-40' : ''}`}>
        <span className={`w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${state === 'now' ? 'bg-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.7)]' : 'bg-white/10 text-gray-300'}`}>{n}</span>
        <span className="text-[13.5px] font-bold text-white">{text}</span>
    </div>
);

const DoneRow: React.FC<{ label: string; value: string; onChange?: () => void }> = ({ label, value, onChange }) => (
    <div className="flex items-center gap-2.5 py-1">
        <span className="w-[22px] h-[22px] rounded-full bg-white/10 text-blue-400 flex items-center justify-center shrink-0"><Icons.Check size={12} strokeWidth={3} /></span>
        <span className="flex-1 min-w-0 leading-tight">
            <span className="block text-[9.5px] font-bold uppercase tracking-wider text-gray-500">{label}</span>
            <span className="block text-[13px] font-bold text-white truncate">{value}</span>
        </span>
        {onChange && <button onClick={onChange} className="px-2 py-1 text-[11.5px] font-bold text-blue-400 active:opacity-60">Change</button>}
    </div>
);

const Option: React.FC<{ label: string; caption: string; icon?: string; onClick: () => void }> = ({ label, caption, icon, onClick }) => {
    const Icon = icon ? Icons[icon] ?? Icons.Flag : null;
    return (
        <button onClick={onClick} className="w-full flex items-center gap-2.5 px-3 py-2 text-left border-b border-white/[0.06] last:border-b-0 active:bg-white/10 transition-colors">
            {Icon && <span className="w-[26px] h-[26px] rounded-full bg-white/[0.07] flex items-center justify-center text-gray-200 shrink-0"><Icon size={13} /></span>}
            <span className="flex-1 min-w-0 leading-tight">
                <span className="block text-[13px] font-bold text-white">{label}</span>
                <span className="block text-[11px] text-gray-400">{caption}</span>
            </span>
            <Icons.ChevronRight size={14} className="text-gray-600 shrink-0" />
        </button>
    );
};

const Card: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => (
    <div role="group" aria-label={label} className="rounded-[16px] bg-white/5 border border-white/10 overflow-hidden">{children}</div>
);

const ReportDrawer: React.FC = () => {
    const { setReportTarget } = useStoreSetters();
    const { reportTarget } = useUIState();
    // The drawer keeps showing what it reported while it slides away.
    const [target, setTarget] = useState<ReportTarget | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const isOpen = !!reportTarget;
    const close = () => setReportTarget(null);

    const [category, setCategory] = useState<ReportCategory | null>(null);
    const [reason, setReason] = useState<ReportReason | null>(null);
    const [service, setService] = useState<Service | null>(null);
    const [details, setDetails] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (reportTarget) {
            setTarget(reportTarget);
            setCategory(null); setReason(null); setService(null); setDetails(''); setError(null); setSent(false); setSending(false);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [reportTarget]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    useBackOverlay('report', isOpen, (open) => { if (!open) close(); });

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

    // Moderation services: Bluesky's + the ones subscribed to in Settings that take this kind of report.
    const kind = target?.kind ?? 'post';
    const { data: prefs } = usePreferencesQuery(isOpen && kind !== 'message' && !target?.demo);
    const dids = useMemo(() => [BSKY_LABELER_DID, ...(prefs?.moderationPrefs.labelers ?? []).map(l => l.did).filter(d => d !== BSKY_LABELER_DID)], [prefs]);
    const { data: views } = useSettingQuery(preferenceKeys.labelers(dids), () => fetchLabelers(dids), isOpen && !!prefs && kind !== 'message');
    const services: Service[] = useMemo(() => {
        const bsky: Service = { did: BSKY_LABELER_DID, name: 'Bluesky Moderation Service', handle: 'moderation.bsky.app' };
        // Messages are always reviewed by Bluesky.
        if (kind === 'message' || !views) return [bsky];
        const list = views.filter(v => v.creator?.did === BSKY_LABELER_DID || serviceAccepts(v, kind, target?.collection)).map(v => ({
            did: v.creator.did,
            name: v.creator.displayName || v.creator.handle,
            handle: v.creator.handle,
            avatar: v.creator.avatar,
            reasonTypes: v.reasonTypes,
        }));
        return list.some(s => s.did === BSKY_LABELER_DID) ? list : [bsky, ...list];
    }, [views, kind, target?.collection]);
    // With only one service there is nothing to choose.
    const chosenService = service ?? (reason && services.length === 1 ? services[0] : null);

    if (!isRendered || !target) return null;

    const pickCategory = (c: ReportCategory) => {
        setCategory(c);
        setReason(c.reasons.length === 0 ? OTHER_REASON : null);
        setService(null);
    };
    const send = async () => {
        if (!category || !reason || !chosenService) return;
        setSending(true);
        setError(null);
        try {
            if (!target.demo) {
                await submitReport(target.subject, reasonForService(reason, category, chosenService.reasonTypes), details, chosenService.did, BSKY_LABELER_DID);
            }
            setSent(true);
            target.onReported?.();
            setTimeout(() => setReportTarget(null), 1400);
        } catch {
            setError("Couldn't send the report. Try again.");
        } finally {
            setSending(false);
        }
    };

    const step = !category ? 1 : !reason ? 2 : !chosenService ? 3 : 4;
    const { preview } = target;

    return createPortal(
        <div className="fixed inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={close}
            />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={target?.title || TITLES[kind]}
                className={`relative w-full md:max-w-md max-h-[92dvh] flex flex-col rounded-t-[26px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="mx-auto mt-2 w-10 h-1.5 rounded-full bg-white/20 shrink-0" />
                <div className="h-[44px] px-4 flex items-center shrink-0">
                    <h2 className="flex-1 text-[16px] font-black text-white">{target?.title || TITLES[kind]}</h2>
                    <button aria-label="Close" onClick={close} className="w-[28px] h-[28px] rounded-full bg-white/10 flex items-center justify-center text-gray-300 active:scale-90 transition-transform"><Icons.X size={15} /></button>
                </div>

                {/* What is being reported */}
                <div className="mx-4 mb-2.5 px-3 py-2 rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 shrink-0">
                    {preview.avatarUrl
                        ? <img src={preview.avatarUrl} alt="" className="w-[24px] h-[24px] rounded-full object-cover bg-gray-800 shrink-0" />
                        : <span className="w-[24px] h-[24px] rounded-full bg-white/10 flex items-center justify-center text-gray-400 shrink-0"><Icons.User size={13} /></span>}
                    <span className="min-w-0 leading-tight">
                        <span className="block text-[10.5px] font-bold text-gray-500 truncate">{preview.name}</span>
                        {preview.text && <span className="block text-[12.5px] text-gray-200 truncate">{preview.text}</span>}
                    </span>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pb-[calc(20px+env(safe-area-inset-bottom))] flex flex-col gap-2">
                    {sent ? (
                        <div role="status" className="py-10 flex flex-col items-center text-center">
                            <span className="w-[44px] h-[44px] rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center mb-3"><Icons.Check size={22} strokeWidth={3} /></span>
                            <span className="text-[15px] font-black text-white">Thanks for reporting</span>
                            <span className="text-[12px] text-gray-400 mt-1">{chosenService?.name} will review it.</span>
                        </div>
                    ) : (
                        <>
                            {category
                                ? <DoneRow label="Category" value={category.label} onChange={() => { setCategory(null); setReason(null); setService(null); }} />
                                : <>
                                    <StepHead n={1} text={QUESTION[kind]} state="now" />
                                    <Card label="Categories">{REPORT_CATEGORIES.map(c => <Option key={c.id} label={c.label} caption={c.caption} icon={c.icon} onClick={() => pickCategory(c)} />)}</Card>
                                </>}

                            {category && category.reasons.length > 0 && (reason
                                ? <DoneRow label="Reason" value={reason.label} onChange={() => { setReason(null); setService(null); }} />
                                : <>
                                    <StepHead n={2} text="Select a reason" state="now" />
                                    <Card label="Reasons">{category.reasons.map(r => <Option key={r.type} label={r.label} caption={r.caption} onClick={() => setReason(r)} />)}</Card>
                                </>)}
                            {step < 2 && <StepHead n={2} text="Select a reason" state="todo" />}

                            {reason && (chosenService
                                ? <DoneRow label="Moderation service" value={chosenService.name} onChange={services.length > 1 ? () => setService(null) : undefined} />
                                : <>
                                    <StepHead n={3} text="Select moderation service" state="now" />
                                    <Card label="Moderation services">{services.map(s => (
                                        <button key={s.did} onClick={() => setService(s)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left border-b border-white/[0.06] last:border-b-0 active:bg-white/10">
                                            {s.avatar
                                                ? <img src={s.avatar} alt="" className="w-[28px] h-[28px] rounded-full object-cover shrink-0" />
                                                : <span className="w-[28px] h-[28px] rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0"><Icons.Shield size={14} /></span>}
                                            <span className="flex-1 min-w-0 leading-tight">
                                                <span className="block text-[13px] font-bold text-white truncate">{s.name}</span>
                                                <span className="block text-[11px] text-gray-500 truncate">@{s.handle}</span>
                                            </span>
                                            <Icons.ChevronRight size={14} className="text-gray-600 shrink-0" />
                                        </button>
                                    ))}</Card>
                                    <p className="px-1 text-[11px] text-gray-500 leading-snug">Only services that take this kind of report are shown.</p>
                                </>)}
                            {step < 3 && <StepHead n={3} text="Select moderation service" state="todo" />}

                            {step === 4 ? (
                                <>
                                    <StepHead n={4} text="Submit report" state="now" />
                                    <textarea
                                        value={details}
                                        onChange={(e) => setDetails(e.target.value.slice(0, DETAILS_MAX))}
                                        placeholder="Add details (optional)"
                                        aria-label="Details"
                                        rows={3}
                                        className="w-full rounded-[12px] bg-white/5 border border-white/10 px-3 py-2 text-[13px] text-white placeholder-gray-500 resize-none focus:outline-none focus:bg-white/10"
                                    />
                                    <div className="-mt-1 text-right text-[10px] text-gray-600 pr-1">{details.length} / {DETAILS_MAX}</div>
                                    {error && <p role="alert" className="text-[12px] text-red-400 text-center">{error}</p>}
                                    <button
                                        onClick={send}
                                        disabled={sending}
                                        className="h-[42px] rounded-full bg-red-500 text-white text-[14px] font-black flex items-center justify-center gap-2 shadow-[0_8px_26px_rgba(239,68,68,0.35)] active:scale-[0.98] transition-transform disabled:opacity-60"
                                    >
                                        {sending ? <Icons.Loader2 size={16} className="animate-spin" /> : <Icons.Flag size={15} />} Send report
                                    </button>
                                    <p className="text-[11px] text-gray-500 text-center">They won't know who reported them.</p>
                                </>
                            ) : <StepHead n={4} text="Submit report" state="todo" />}
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default ReportDrawer;
