import React, { useState, useEffect, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useIdentity } from '../../hooks/useIdentity';
import { Icons, type IconType } from '../../constants';
import { User } from '../../types';
import { isAutomated } from '../../utils/verification';
import BotIcon from '../icons/BotIcon';
import { avatarOr } from '../../utils/defaultAvatar';
import type { AccountState } from '../../services/identity';
import { hostOf, isBlueskyHost } from '../../services/handleServer';
import { useHandleServer } from '../../hooks/useHandleServer';
import { blueskyLabel, CHANGE_TEXT, dayText, isNewAccount, isRecentChange, shortDid } from '../../utils/identityFacts';

interface IdentityDetailsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user: User | null;
}

/** How a check went: fine · worth a look (a fact, no proof of anything) · wrong for certain · couldn't be checked. */
type Sign = 'ok' | 'warn' | 'bad' | 'none';
interface Finding { sign?: Sign; text: string; /** The line's colour when it isn't the sign's. */ tone?: 'none' | 'info' }

const SIGNS: Record<Sign, { badge: string; icon: IconType; text: string }> = {
    ok: { badge: 'bg-emerald-500 text-black', icon: Icons.Check, text: 'text-emerald-400' },
    warn: { badge: 'bg-amber-400 text-black', icon: Icons.TriangleAlert, text: 'text-amber-300' },
    bad: { badge: 'bg-rose-500 text-white', icon: Icons.X, text: 'text-rose-400' },
    none: { badge: 'bg-zinc-600 text-white', icon: Icons.Minus, text: 'text-gray-500' },
};
const CHECKING: Finding = { text: 'Checking…', tone: 'none' };

const ACCOUNT: Record<Exclude<AccountState, 'unknown'>, Finding> = {
    active: { sign: 'ok', text: 'Active account' },
    takendown: { sign: 'bad', text: 'Taken down' },
    suspended: { sign: 'bad', text: 'Suspended' },
    deleted: { sign: 'bad', text: 'Account deleted' },
    deactivated: { sign: 'warn', text: 'Deactivated for now' },
    missing: { sign: 'warn', text: 'Not found on its server' },
};

const IdentityRow: React.FC<{
    title: string;
    value: string;
    finding: Finding;
    icon: IconType;
    /** What the copy button copies; without it there is no button. */
    copy?: string;
    mono?: boolean;
    /** The history: the row opens and closes what is under it. */
    expanded?: boolean;
    onExpandedChange?: (expanded: boolean) => void;
    children?: React.ReactNode;
}> = ({ title, value, finding, icon: Icon, copy, mono = true, expanded, onExpandedChange, children }) => {
    const [copied, setCopied] = useState(false);
    const sign = finding.sign && SIGNS[finding.sign];
    const tone = finding.tone === 'info' ? 'text-blue-400' : finding.tone === 'none' ? 'text-gray-500' : (sign?.text ?? 'text-gray-500');
    const handleCopy = () => {
        navigator.clipboard.writeText(copy!);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    const content = (
        <>
            <span className="relative w-10 h-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center flex-shrink-0 text-gray-400">
                <Icon size={20} />
                {sign && (
                    <span className={`absolute -right-1 -bottom-1 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-[#0a0a0a] ${sign.badge}`}>
                        <sign.icon size={9} strokeWidth={4} />
                    </span>
                )}
            </span>
            <span className="flex-1 min-w-0 block text-left">
                <span className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-0.5">{title}</span>
                <span className={`block font-medium text-gray-200 truncate ${mono ? 'font-mono' : ''} ${value.length > 24 ? 'text-[12.5px] leading-5 tracking-[-.02em]' : 'text-sm'}`}>{value}</span>
                <span className={`block text-xs font-bold mt-0.5 truncate ${tone}`}>{finding.text}</span>
            </span>
        </>
    );
    return (
        <div data-identity-row={title} data-sign={finding.sign ?? ''} className="border-b border-white/5 last:border-0">
            {onExpandedChange ? (
                <button onClick={() => onExpandedChange(!expanded)} aria-expanded={expanded} className="w-full flex items-center gap-4 py-[13px]">
                    {content}
                    <span className="w-10 h-10 flex items-center justify-center text-gray-500 flex-shrink-0">
                        <Icons.ChevronDown size={18} className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
                    </span>
                </button>
            ) : (
                <div className="flex items-center gap-4 py-[13px]">
                    {content}
                    {copy && (
                        <button
                            onClick={handleCopy}
                            aria-label={`Copy ${title}`}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border transition-all active:scale-95 ${copied ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-transparent border-transparent hover:bg-white/5 text-gray-500 hover:text-white'}`}
                        >
                            {copied ? <Icons.Check size={18} /> : <Icons.Copy size={18} />}
                        </button>
                    )}
                </div>
            )}
            {children}
        </div>
    );
};

/** What a row keeps folded under it. */
const Fold: React.FC<{ isOpen: boolean; children: React.ReactNode }> = ({ isOpen, children }) => (
    <div className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} inert={!isOpen}>
        {children}
    </div>
);

const IdentityDetailsDrawer: React.FC<IdentityDetailsDrawerProps> = ({ isOpen, onClose, user }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [allCopied, setAllCopied] = useState(false);
    const [showAbout, setShowAbout] = useState(false);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [isVerificationOpen, setIsVerificationOpen] = useState(false);
    const [now, setNow] = useState(Date.now);
    const drawerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            setShowAbout(false);
            setIsHistoryOpen(false);
            setIsVerificationOpen(false);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen, user?.id]);
    // "Checked just now" doesn't stay when the drawer is left open.
    useEffect(() => {
        if (!isOpen) return;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered && !!user, onClose);
    // "What is this?" closes with a click anywhere outside it, and that click does nothing else (owner 2026-12-28).
    const aboutRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!showAbout) return;
        const onClick = (e: MouseEvent) => {
            if (aboutRef.current?.contains(e.target as Node)) return;
            e.preventDefault();
            e.stopPropagation();
            setShowAbout(false);
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [showAbout]);
    const identity = useIdentity(user, isOpen);
    const givenBy = useHandleServer(identity.handle, isOpen ? user?.id : undefined);

    if (!isRendered || !user) return null;

    const did = user.id;
    const { handle, log, handleCheck, server, verification, verificationCheck, isChecking, checkedAt } = identity;
    const unchecked: Finding = { sign: 'none', text: navigator.onLine ? 'Couldn’t check it now' : 'You’re offline' };
    const { pds, changes } = log.data ?? {};
    const createdAt = log.data?.createdAt ?? user.createdAt;

    // ── What each row says ──
    const account: Finding = log.data?.deleted ? ACCOUNT.deleted
        : server.data ? (server.data.account === 'unknown' ? unchecked : ACCOUNT[server.data.account])
        : server.isError || log.isError ? unchecked : CHECKING;

    const lastHandleChange = changes?.find((c) => c.kind === 'handle' || c.kind === 'own-domain' || c.kind === 'no-domain')?.at;
    const handleFinding: Finding = handleCheck.data === 'other' ? { sign: 'bad', text: 'Belongs to another account' }
        : handleCheck.data === 'nowhere' ? { sign: 'warn', text: givenBy === null ? 'The domain points nowhere now' : 'It leads to no account now' }
        : handleCheck.data === 'theirs' ? (isRecentChange(lastHandleChange, now) ? { sign: 'warn', text: `Changed ${dayText(lastHandleChange!, now).toLowerCase()}` }
            : givenBy ? { sign: 'ok', text: `Given by ${givenBy}`, tone: 'none' } : { sign: 'ok', text: 'It leads to this account' })
        : handleCheck.isError || (!handleCheck.isFetching && !log.isPending) ? unchecked : CHECKING;

    const host = hostOf(pds);
    const runBy = isBlueskyHost(host) ? 'run by Bluesky' : 'independent';
    const serverState = server.data?.host;
    const serverFinding: Finding = log.isSuccess && !host ? { sign: 'none', text: 'This kind of ID doesn’t list it' }
        : serverState === 'online' ? { sign: 'ok', text: ['Online', server.data?.ms && `${server.data.ms} ms`, runBy].filter(Boolean).join(' · ') }
        : serverState === 'quiet' ? { sign: 'none', text: `Quiet lately · ${runBy}` }
        : serverState === 'offline' ? { sign: 'warn', text: `Offline · ${runBy}` }
        : server.isError ? { sign: 'none', text: navigator.onLine ? `No answer · ${runBy}` : 'You’re offline' }
        : serverState || log.isError ? unchecked : CHECKING;

    const count = changes?.length ?? 0;
    const isNew = isNewAccount(createdAt, now);
    const changesText = `${count} change${count === 1 ? '' : 's'}`;
    const history: Finding = log.isPending ? CHECKING
        : isNew ? { sign: 'warn', text: `${dayText(createdAt!, now)} · ${count ? `${changesText} since` : 'new account'}` }
        : log.isError ? unchecked
        : !changes ? { sign: 'none', text: 'This kind of ID keeps no history' }
        : count ? { text: `${changesText} · last one ${dayText(changes[0].at, now)}`, tone: 'info' }
        : { text: 'No changes since', tone: 'info' };

    // Only for who has one: not being verified says nothing about anybody (owner 2026-12-27).
    const by = verification?.by ?? [];
    const verified: { value: string; finding: Finding } | undefined = !verification ? undefined
        : verification.isVerifier ? { value: 'Trusted source', finding: { sign: 'ok', text: 'Chosen by Bluesky to verify others' } }
        : by.length ? { value: by.length === 1 ? `Verified by ${by[0].name}` : `Verified by ${by.length} trusted sources`, finding: { sign: 'ok', text: `Since ${new Date(by[0].at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}` } }
        : verification.onlyInvalid ? { value: 'Not verified now', finding: { sign: 'warn', text: 'An earlier verification isn’t valid' } }
        : undefined;

    if (verified && verificationCheck !== 'done') verified.finding = verificationCheck === 'failed' ? unchecked : CHECKING;

    const label = blueskyLabel(user.labels, now);
    const notice = handleFinding.sign === 'bad' ? { title: 'This handle isn’t theirs', text: `${handle} belongs to another account, so this may not be who it says it is.` }
        : label ? { title: 'Labeled by Bluesky', text: `Bluesky’s moderation put this label on the account: ${label}.` }
        : account.sign === 'bad' ? { title: 'This account isn’t active', text: `${account.text}, according to the network.` }
        : undefined;

    const signs = [account, handleFinding, serverFinding, history, verified?.finding].map((f) => f?.sign);
    const worst: Sign = notice ? 'bad' : signs.includes('warn') ? 'warn' : signs.includes('none') ? 'none' : 'ok';
    const minutes = Math.floor((now - checkedAt) / 60_000);
    const checkedText = isChecking || !checkedAt ? 'Checking…' : minutes < 1 ? 'Checked just now' : `Checked ${minutes} min ago`;

    const handleCopyAll = () => {
        navigator.clipboard.writeText(JSON.stringify({ handle, did, pds, createdAt }, null, 2));
        setAllCopied(true);
        setTimeout(() => setAllCopied(false), 2000);
    };

    return (
        <div data-identity-drawer className="sheet-place absolute inset-0 z-[910] flex items-end justify-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Drawer */}
            <div
                ref={drawerRef}
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col relative pb-[var(--sab)] max-h-[calc(100dvh-70px-var(--sat))]`}
            >
                {/* Handle */}
                <div className="sheet-grip absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full pointer-events-none z-20" />

                {/* Header */}
                <div className="h-[60px] flex items-center justify-between px-6 border-b border-white/5 flex-shrink-0">
                    <div className="flex items-center gap-2">
                        <Icons.Fingerprint size={18} className="text-blue-500" />
                        <h3 className="text-sm font-bold text-white uppercase tracking-wider">Network Identity</h3>
                    </div>
                    <button
                        onClick={handleCopyAll}
                        className={`text-[10px] font-bold px-3 py-1.5 rounded-lg border transition-all ${allCopied ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-white/5 text-gray-400 border-white/5 hover:text-white hover:bg-white/10'}`}
                    >
                        {allCopied ? 'COPIED' : 'COPY ALL'}
                    </button>
                </div>

                <div className="overflow-y-auto no-scrollbar flex-1 px-5 pt-1">
                    {/* Only when something is wrong for certain */}
                    {notice && (
                        <div role="alert" className="mt-3 mb-1 rounded-2xl border bg-rose-500/[.08] border-rose-500/25 px-3.5 py-3 flex gap-3 animate-soft-in">
                            <Icons.ShieldAlert size={17} className="text-rose-400 mt-px flex-shrink-0" />
                            <div className="min-w-0">
                                <div className="text-[13px] font-bold leading-[18px] text-white">{notice.title}</div>
                                <div className="text-[11.5px] text-gray-400 leading-[16px] mt-0.5 break-words">{notice.text}</div>
                            </div>
                        </div>
                    )}

                    {isAutomated(user.id, user) && <IdentityRow title="Automated account" value="Posts by itself" finding={{ text: 'Marked as automated by its owner' }} icon={BotIcon} mono={false} />}
                    {verified && (
                        <IdentityRow title="Verification" value={verified.value} finding={verified.finding} icon={Icons.BadgeCheck} mono={false}
                            expanded={isVerificationOpen} onExpandedChange={by.length ? setIsVerificationOpen : undefined}>
                            {by.length > 0 && (
                                <Fold isOpen={isVerificationOpen}>
                                    <div className="overflow-hidden ml-14 mr-3">
                                        {by.map((v) => (
                                            <div key={`${v.did}-${v.at}`} data-verified-by className="flex items-center gap-2.5 pb-2.5">
                                                <img src={avatarOr(v.avatar)} alt="" className="w-6 h-6 rounded-full object-cover bg-zinc-800 flex-shrink-0" />
                                                <span className="flex-1 min-w-0 truncate text-[12.5px] font-semibold text-gray-200">{v.name}</span>
                                                <span className="text-[11px] text-gray-500 whitespace-nowrap">{new Date(v.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                            </div>
                                        ))}
                                        <p className="pb-4 text-[11px] leading-[15px] text-gray-500">Trusted sources are chosen by Bluesky.</p>
                                    </div>
                                </Fold>
                            )}
                        </IdentityRow>
                    )}
                    <IdentityRow title="Decentralized ID (DID)" value={shortDid(did)} finding={account} icon={Icons.Hash} copy={did} />
                    <IdentityRow title="Handle" value={handle} finding={handleFinding} icon={Icons.AtSign} copy={handle} />
                    <IdentityRow title="Personal Data Server (PDS)" value={host || (log.isPending ? '…' : 'Unknown')} finding={serverFinding} icon={Icons.Server} copy={host ? pds : undefined} />
                    {label && <IdentityRow title="Bluesky’s moderation" value={label} finding={{ sign: 'bad', text: 'Label put by Bluesky' }} icon={Icons.Flag} mono={false} />}
                    <IdentityRow
                        title="History"
                        value={createdAt ? `Created ${new Date(createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : log.isPending ? '…' : 'Unknown'}
                        finding={history}
                        icon={Icons.History}
                        mono={false}
                        expanded={isHistoryOpen}
                        onExpandedChange={count ? setIsHistoryOpen : undefined}
                    >
                        {count > 0 && (
                            <Fold isOpen={isHistoryOpen}>
                                <ol className="overflow-hidden ml-14 mr-3">
                                    {[...changes!.map((c) => ({ text: CHANGE_TEXT[c.kind], at: c.at, first: false })), { text: 'Account created', at: createdAt!, first: true }].map((c, i) => {
                                        const recent = c.first ? isNew : isRecentChange(c.at, now);
                                        return (
                                            <li key={`${c.at}-${i}`} className={`relative flex gap-3 ${c.first ? 'pb-4' : 'pb-3'}`}>
                                                {!c.first && <span className="absolute left-[3.5px] top-[9px] h-full w-px bg-white/10" />}
                                                <span className={`relative mt-[5px] w-2 h-2 rounded-full flex-shrink-0 ${c.first ? 'bg-gray-500' : recent ? 'bg-amber-400' : 'bg-blue-500'}`} />
                                                <span className="flex-1 text-[12px] leading-[17px] text-gray-200">{c.text}</span>
                                                <span className={`text-[11px] leading-[17px] whitespace-nowrap ${recent ? 'text-amber-300' : 'text-gray-500'}`}>{dayText(c.at, now)}</span>
                                            </li>
                                        );
                                    })}
                                </ol>
                            </Fold>
                        )}
                    </IdentityRow>
                </div>

                {/* Footer: when it was checked, and what all this is */}
                <div className="relative mx-6 mb-4 desk:mb-0 border-t border-white/5 flex items-center justify-between flex-shrink-0 text-[11.5px] font-semibold">
                    <div
                        inert={!showAbout}
                        ref={aboutRef}
                        className={`absolute bottom-[48px] -left-1 -right-1 bg-[#1a1a1a] border border-white/10 rounded-2xl p-4 shadow-2xl transition-all duration-300 origin-bottom ${showAbout ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-4 pointer-events-none'}`}
                    >
                        <div className="flex items-start gap-3">
                            <div className="p-2 bg-green-500/10 rounded-lg text-green-400"><Icons.Globe size={16} /></div>
                            <div className="flex-1">
                                <h4 className="text-[12.5px] font-bold text-white mb-0.5">An open network</h4>
                                <p className="text-[11.5px] font-normal text-gray-400 leading-[17px]">
                                    This account isn’t tied to one company: its ID is permanent, and the handle or the server can change without losing followers.
                                </p>
                                {did.startsWith('did:plc:') && (
                                    <a href={`https://web.plc.directory/did/${did}`} target="_blank" rel="noopener noreferrer" className="mt-2 pt-2 border-t border-white/5 flex items-center gap-1 text-blue-400 font-bold">
                                        See the public record <Icons.ArrowUpRight size={12} strokeWidth={2.5} />
                                    </a>
                                )}
                            </div>
                            <button onClick={() => setShowAbout(false)} aria-label="Close explanation" className="text-gray-500 hover:text-white"><Icons.X size={14} /></button>
                        </div>
                    </div>

                    <button onClick={() => { void identity.checkAgain().then(() => setNow(Date.now())); }} disabled={isChecking} aria-label="Check again" data-worst={isChecking ? '' : worst} className="h-11 flex items-center gap-1.5 text-gray-500">
                        {!isChecking && (worst === 'ok'
                            ? <Icons.ShieldCheck size={13} className={SIGNS.ok.text} />
                            : <Icons.ShieldAlert size={13} className={SIGNS[worst].text} />)}
                        <span>{checkedText}</span>
                        <Icons.RefreshCw size={12} strokeWidth={2.5} className={`ml-0.5 text-gray-400 ${isChecking ? 'animate-spin' : ''}`} />
                    </button>
                    <button onClick={() => setShowAbout(true)} aria-expanded={showAbout} className="h-11 flex items-center gap-1.5 text-gray-400">
                        What is this? <Icons.Info size={12} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default IdentityDetailsDrawer;
