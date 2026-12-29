import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { useStoreSetters, useUIState, useAccountState } from '../../store/useAppStore';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { logout as atpLogout, signedInUser } from '../../services/atp';
import type { User } from '../../types';

/*
 * "Accounts" from the side menu's account card (design "C2", look "c", owner 2026-12-17,
 * docs/history/design/accounts/round2-flow.png + round2-button.png): the accounts signed in on this device,
 * the active one first with an "Active" tag; the others have "Switch"; ⋯ on each = View profile / Sign out.
 * "Add another account" opens the login screen that already exists. Handles as @text, no pills.
 */

interface Props {
    currentUser?: User | null;
    onAddAccount: () => void;
    onViewProfile: (user: User, isActive: boolean) => void;
}

const Avatar: React.FC<{ user: User; size: number }> = ({ user, size }) => user.avatarUrl
    ? <img src={user.avatarUrl} alt="" className="rounded-full object-cover shrink-0 bg-zinc-800" style={{ width: size, height: size }} />
    : <span className="rounded-full shrink-0 bg-gradient-to-br from-blue-500 to-violet-600" style={{ width: size, height: size }} />;

const handleOf = (u: User) => u.handle.replace(/^@/, '');

const AccountsDrawer: React.FC<Props> = ({ currentUser, onAddAccount, onViewProfile }) => {
    const { setIsAccountsOpen, setAccounts } = useStoreSetters();
    const { isAccountsOpen: isOpen } = useUIState();
    const { accounts, switchAccount } = useAccountState();
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    // The ⋯ menu: which account, and where (fixed, measured from its button; outside the sheet, which moves).
    const [menu, setMenu] = useState<{ user: User; top?: number; bottom?: number; right: number } | null>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const close = () => setIsAccountsOpen(false);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setBusy(null); setMenu(null);
            setIsRendered(true);
        } else {
            setIsAnimating(false); setMenu(null);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    useBackOverlay('accounts', isOpen, (open) => { if (!open) close(); });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            if (menu) setMenu(null); else close();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    if (!isRendered) return null;
    const me = currentUser || signedInUser();
    // The active account first, then the others in the order they were added.
    const list = [
        accounts.find(a => a.id === me.id) || me,
        ...accounts.filter(a => a.id !== me.id),
    ];

    const doSwitch = async (u: User) => {
        if (busy) return;
        setBusy(u.id);
        try { await switchAccount(u.id); } finally { setBusy(null); }
    };
    const openMenu = (u: User, e: React.MouseEvent<HTMLButtonElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        const right = Math.max(12, window.innerWidth - r.right);
        // Below the button, or above it when it would not fit.
        setMenu(r.bottom + 6 + 110 > window.innerHeight - 12
            ? { user: u, bottom: window.innerHeight - r.top + 6, right }
            : { user: u, top: r.bottom + 6, right });
    };
    const signOut = async (u: User) => {
        setMenu(null);
        await atpLogout(u.id);
        // Signing out of the active account reloads into the next one; another one just leaves the list.
        if (u.id !== me.id) setAccounts(accounts.filter(a => a.id !== u.id));
    };

    return createPortal(
        <div className="sheet-place fixed inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label="Accounts"
                data-accounts-drawer
                className={`sheet relative w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col max-h-[90vh] text-white`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-2 pointer-events-none flex-shrink-0" />
                <div className="px-3 pb-[calc(24px+env(safe-area-inset-bottom))] desk:pb-[18px] pt-1 overflow-y-auto no-scrollbar">
                    <div className="px-2 pb-2.5 text-[17px] font-bold">Accounts</div>
                    <div className="space-y-1.5">
                        {list.map(u => {
                            const active = u.id === me.id;
                            return (
                                <div
                                    key={u.id}
                                    data-account-row={handleOf(u)}
                                    // The whole row switches (owner 2026-12-17); only ⋯ does something else.
                                    role={active ? undefined : 'button'}
                                    tabIndex={active ? undefined : 0}
                                    aria-label={active ? undefined : `Switch to @${handleOf(u)}`}
                                    onClick={active ? undefined : () => doSwitch(u)}
                                    onKeyDown={active ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doSwitch(u); } }}
                                    className={`flex items-center gap-3 h-16 px-3 rounded-2xl border ${active ? 'bg-white/[.07] border-blue-500/40' : 'bg-white/[.03] border-white/5 cursor-pointer active:bg-white/[.08] transition-colors'}`}
                                >
                                    <Avatar user={u} size={40} />
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[14px] font-bold truncate">{u.displayName || handleOf(u)}</div>
                                        <div className="text-[12px] text-zinc-400 truncate mt-0.5">@{handleOf(u)}</div>
                                    </div>
                                    {active ? (
                                        <span className="px-2.5 h-7 rounded-full bg-blue-500/15 text-blue-300 text-[11px] font-bold flex items-center shrink-0">Active</span>
                                    ) : (
                                        <span className={`px-3 h-7 rounded-full bg-white text-black text-[11px] font-bold flex items-center gap-1 shrink-0 ${busy && busy !== u.id ? 'opacity-60' : ''}`} data-switch>
                                            {busy === u.id && <Icons.Loader2 size={12} className="animate-spin" />}Switch
                                        </span>
                                    )}
                                    <button
                                        onClick={(e) => { e.stopPropagation(); openMenu(u, e); }}
                                        aria-label={`More for @${handleOf(u)}`}
                                        className={`w-7 h-7 -mr-1 rounded-full flex items-center justify-center shrink-0 ${menu?.user.id === u.id ? 'bg-white/10 text-white' : 'text-zinc-500'}`}
                                    >
                                        <Icons.Ellipsis size={18} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <button
                        onClick={onAddAccount}
                        data-add-account
                        className="mt-3 w-full h-12 rounded-full bg-white/[.08] border border-white/10 flex items-center justify-center gap-2 text-[14px] font-bold active:bg-white/15 transition-colors"
                    >
                        <Icons.Plus size={17} /> Add another account
                    </button>
                </div>
            </div>
            {menu && (
                <>
                    <div className="absolute inset-0 pointer-events-auto" onClick={() => setMenu(null)} />
                    <div
                        role="menu"
                        data-account-menu
                        className="fixed w-[200px] rounded-2xl bg-[#1c1c1f] border border-white/10 shadow-2xl p-1.5 pointer-events-auto text-white"
                        style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
                    >
                        <button role="menuitem" onClick={() => { setMenu(null); onViewProfile(menu.user, menu.user.id === me.id); }} className="w-full flex items-center gap-2.5 px-3 h-10 rounded-xl text-[13px] font-semibold active:bg-white/10">
                            <Icons.User size={15} /> View profile
                        </button>
                        <button role="menuitem" onClick={() => signOut(menu.user)} className="w-full flex items-center gap-2.5 px-3 h-10 rounded-xl text-[13px] font-semibold text-red-400 active:bg-white/10">
                            <Icons.LogOut size={15} /> Sign out
                        </button>
                    </div>
                </>
            )}
        </div>,
        document.body,
    );
};

export default AccountsDrawer;
