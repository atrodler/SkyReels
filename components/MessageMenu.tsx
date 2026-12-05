import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../constants';
import { ChatMessage } from '../types';
import { useBackOverlay } from '../hooks/useBackState';

/*
 * Long press on a chat message (design "final" → M3, docs/design/messages):
 * everything blurs, the message stays sharp where it was, a glass bar of
 * reactions above it and a glass menu below it. Tapping a reaction I already
 * sent takes it back. "+" opens the emoji drawer to react with any emoji.
 */

export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];

export const REPORT_REASONS: { label: string; reasonType: string }[] = [
    { label: 'Spam', reasonType: 'com.atproto.moderation.defs#reasonSpam' },
    { label: 'Rude or harassing', reasonType: 'com.atproto.moderation.defs#reasonRude' },
    { label: 'Sexual content', reasonType: 'com.atproto.moderation.defs#reasonSexual' },
    { label: 'Something else', reasonType: 'com.atproto.moderation.defs#reasonOther' },
];

export interface MessageMenuTarget {
    message: ChatMessage;
    /** The pressed message's element: copied into the menu, sharp over the blur. */
    element: HTMLElement;
}

interface MessageMenuProps {
    target: MessageMenuTarget | null;
    onClose: () => void;
    onReact: (message: ChatMessage, value: string) => void;
    onMoreReactions: (message: ChatMessage) => void;
    onCopy: (message: ChatMessage) => void;
    onTranslate: (message: ChatMessage) => void;
    onDelete: (message: ChatMessage) => void;
    onReport: (message: ChatMessage, reasonType: string) => void;
}

const BAR_H = 52;
const GAP = 8;
const SAFE_TOP = 56;   // below the top controls
const SAFE_BOTTOM = 64; // above the dock
const SIDE = 12;

const Row: React.FC<{ label: string; icon: any; danger?: boolean; onClick: () => void; trailing?: React.ReactNode }> = ({ label, icon: Icon, danger, onClick, trailing }) => (
    <button
        role="menuitem"
        onClick={onClick}
        className={`w-full h-[44px] px-4 flex items-center justify-between text-[14px] font-medium border-b border-white/[0.06] last:border-b-0 active:bg-white/10 transition-colors ${danger ? 'text-red-400' : 'text-white'}`}
    >
        <span>{label}</span>
        {trailing ?? <Icon size={17} className={danger ? 'text-red-400' : 'text-gray-300'} />}
    </button>
);

const MessageMenu: React.FC<MessageMenuProps> = ({ target, onClose, onReact, onMoreReactions, onCopy, onTranslate, onDelete, onReport }) => {
    const [shown, setShown] = useState(false);
    const [reporting, setReporting] = useState(false);
    const cloneHost = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number; width: number; height: number; menuH: number } | null>(null);
    const open = !!target;

    useBackOverlay('messageMenu', open, (o) => { if (!o) onClose(); }, { tab: 2 });

    useEffect(() => {
        if (!open) { setShown(false); setReporting(false); setPos(null); return; }
        const id = requestAnimationFrame(() => setShown(true));
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', onKey, true); };
    }, [open, onClose]);

    // Copy the pressed message and place bar, message and menu so all of them fit on screen.
    useLayoutEffect(() => {
        if (!target) return;
        const rect = target.element.getBoundingClientRect();
        const menuH = menuRef.current?.offsetHeight ?? 180;
        const viewH = window.innerHeight;
        const total = BAR_H + GAP + rect.height + GAP + menuH;
        const wanted = rect.top - BAR_H - GAP;
        const top = Math.max(SAFE_TOP, Math.min(wanted, viewH - SAFE_BOTTOM - total));
        setPos({ top, left: rect.left, width: rect.width, height: rect.height, menuH });
    }, [target, reporting]);
    useLayoutEffect(() => {
        if (!target || !pos || !cloneHost.current) return;
        const clone = target.element.cloneNode(true) as HTMLElement;
        clone.removeAttribute('data-message-id');
        clone.style.margin = '0';
        // Exactly the original's size: its max-width is a % of the chat, not of this box.
        clone.style.width = `${pos.width}px`;
        clone.style.maxWidth = 'none';
        cloneHost.current.replaceChildren(clone);
    }, [target, pos]);

    if (!target) return null;
    const { message } = target;
    const mine = !!message.isSelf;
    const myReactions = new Set((message.reactions ?? []).filter(r => r.mine).map(r => r.value));
    const side: React.CSSProperties = mine ? { right: SIDE } : { left: SIDE };
    const moved = pos ? pos.top + BAR_H + GAP - (target.element.getBoundingClientRect().top) : 0;

    return createPortal(
        <div className="fixed inset-0 z-[400]" role="dialog" aria-label="Message options">
            <div
                data-testid="message-menu-backdrop"
                onClick={onClose}
                className={`absolute inset-0 bg-black/45 backdrop-blur-lg transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}
            />
            {pos && (
                <>
                    {/* Reactions */}
                    <div
                        role="toolbar"
                        aria-label="React"
                        className="absolute h-[52px] px-1.5 rounded-full bg-[#141414]/80 backdrop-blur-2xl border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.6)] flex items-center gap-0.5 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
                        style={{ top: pos.top, ...side, opacity: shown ? 1 : 0, transform: shown ? 'scale(1)' : 'scale(0.85)', transformOrigin: mine ? 'right bottom' : 'left bottom' }}
                    >
                        {QUICK_REACTIONS.map(value => (
                            <button
                                key={value}
                                aria-label={`React ${value}`}
                                aria-pressed={myReactions.has(value)}
                                onClick={() => { onReact(message, value); onClose(); }}
                                className={`w-[40px] h-[40px] rounded-full text-[24px] flex items-center justify-center active:scale-90 transition-transform ${myReactions.has(value) ? 'bg-blue-500/35 ring-1 ring-blue-400/50' : 'hover:bg-white/10'}`}
                            >
                                {value}
                            </button>
                        ))}
                        <button
                            aria-label="More reactions"
                            onClick={() => onMoreReactions(message)}
                            className="w-[36px] h-[36px] ml-0.5 rounded-full bg-white/10 text-gray-200 flex items-center justify-center active:scale-90 transition-transform"
                        >
                            <Icons.Plus size={18} />
                        </button>
                    </div>

                    {/* The message, sharp over the blur (a copy, moved up/down to fit) */}
                    <div
                        ref={cloneHost}
                        aria-hidden="true"
                        className="absolute pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
                        style={{ top: pos.top + BAR_H + GAP, left: pos.left, width: pos.width, transform: shown ? 'none' : `translateY(${-moved}px)` }}
                    />

                    {/* Menu */}
                    <div
                        ref={menuRef}
                        role="menu"
                        className="absolute w-[230px] rounded-[18px] overflow-hidden bg-[#141414]/80 backdrop-blur-2xl border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.6)] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
                        style={{ top: pos.top + BAR_H + GAP + pos.height + GAP, ...side, opacity: shown ? 1 : 0, transform: shown ? 'scale(1)' : 'scale(0.9)', transformOrigin: mine ? 'right top' : 'left top' }}
                    >
                        {reporting ? (
                            <>
                                <div className="px-4 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">Why are you reporting it?</div>
                                {REPORT_REASONS.map(r => (
                                    <Row key={r.reasonType} label={r.label} icon={Icons.ChevronRight} onClick={() => { onReport(message, r.reasonType); onClose(); }} />
                                ))}
                            </>
                        ) : (
                            <>
                                {!!message.text && <Row label="Copy text" icon={Icons.Copy} onClick={() => { onCopy(message); onClose(); }} />}
                                {!!message.text && <Row label="Translate" icon={Icons.Languages} onClick={() => { onTranslate(message); onClose(); }} />}
                                <Row label="Delete for me" icon={Icons.Trash2} onClick={() => { onDelete(message); onClose(); }} />
                                {!mine && <Row label="Report message" icon={Icons.Flag} danger onClick={() => setReporting(true)} />}
                            </>
                        )}
                    </div>
                </>
            )}
            {/* Measures the menu before it is placed */}
            {!pos && <div ref={menuRef} className="absolute invisible w-[230px]">{/* sized by rows below */}
                {!!message.text && <div className="h-[44px]" />}
                {!!message.text && <div className="h-[44px]" />}
                <div className="h-[44px]" />
                {!mine && <div className="h-[44px]" />}
            </div>}
        </div>,
        document.body,
    );
};

export default MessageMenu;
