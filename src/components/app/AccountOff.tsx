import { useEffect, useState } from 'react';
import { Icons } from '../../constants';
import { ownAccountIsBack, logout, sessionAccess, signedInUser } from '../../services/atp';
import { activateAccount } from '../../services/account';
import { canDo } from '../../services/accountAccess';
import type { OffStatus } from '../../services/accountOff';
import { useStoreSetters } from '../../store/useAppStore';
import { reloadAtHome } from '../../utils/queryCache';

const BLUESKY = 'https://bsky.app';
const SMALL = 'flex-1 h-[40px] rounded-full bg-white/[.08] border border-white/10 text-[13px] font-bold active:scale-95 hover:bg-white/15 transition';

/** In the feed's place when my account was deactivated or suspended somewhere else (owner 2027-01-02, docs/specs/signed-out.md). */
export default function AccountOff({ status }: { status: OffStatus }) {
    const { setIsAccountsOpen } = useStoreSetters();
    const [isBusy, setIsBusy] = useState(false);
    const [hasFailed, setHasFailed] = useState(false);
    const me = signedInUser();
    const isSuspended = status === 'suspended';
    // Only the main password may turn it on again; with the others it is done in Bluesky's own app.
    const canReactivate = !isSuspended && !hasFailed && canDo(sessionAccess(), 'deactivate');
    const Sign = isSuspended ? Icons.ShieldX : Icons.Moon;

    // Back from Bluesky's app, where it may have been turned on again.
    useEffect(() => {
        const look = () => { if (!document.hidden) void ownAccountIsBack().then((isBack) => { if (isBack) reloadAtHome(); }); };
        document.addEventListener('visibilitychange', look);
        return () => document.removeEventListener('visibilitychange', look);
    }, []);

    const act = async () => {
        if (!canReactivate) { window.open(BLUESKY, '_blank', 'noopener'); return; }
        setIsBusy(true);
        try { await activateAccount(); reloadAtHome(); } catch { setHasFailed(true); setIsBusy(false); }
    };

    return (
        <div data-account-off={status} className="w-full h-full flex items-center justify-center px-[22px] bg-black desk:bg-transparent">
            <div className="w-full max-w-[336px] px-[22px] pt-[26px] pb-[18px] rounded-[26px] bg-white/[.07] border border-white/10 flex flex-col items-center text-center text-white">
                <div className="relative">
                    <img src={me.avatarUrl} alt="" className="w-14 h-14 rounded-full object-cover bg-zinc-800 opacity-60" />
                    <span className={`absolute -right-2 -bottom-1 w-[26px] h-[26px] rounded-full border-2 border-[#121214] flex items-center justify-center ${isSuspended ? 'bg-[#5b1a1f] text-red-300' : 'bg-zinc-700 text-zinc-100'}`}><Sign size={12} strokeWidth={2.4} /></span>
                </div>
                <h2 className="mt-3 text-[18px] font-black leading-tight">Your account is {status}</h2>
                <div className="mt-1 max-w-full truncate text-[12.5px] font-bold text-blue-400">@{me.handle.replace(/^@/, '')}</div>
                <p className="mt-2.5 text-[13px] leading-snug text-zinc-400">{isSuspended
                    ? 'Bluesky’s moderation suspended it, so it can’t post, like or follow. Only Bluesky can review it: sign in to its app to ask.'
                    : canReactivate ? 'It was turned off from another app or device. Nobody can see your profile or your posts until you turn it on again.'
                    : `${hasFailed ? 'It couldn’t be turned on from here. ' : 'Nobody can see your profile or your posts. '}Sign in to Bluesky’s app with your main password to turn it on again.`}</p>
                <button onClick={act} disabled={isBusy} className="mt-4 w-full h-[44px] rounded-full bg-white text-black text-[14px] font-extrabold active:scale-95 disabled:opacity-60 transition">
                    {isSuspended ? 'Ask Bluesky to review it' : isBusy ? 'Reactivating…' : canReactivate ? 'Reactivate my account' : 'Reactivate it on Bluesky'}
                </button>
                <div className="mt-2 w-full flex gap-2">
                    <button onClick={() => setIsAccountsOpen(true)} className={SMALL}>Switch account</button>
                    <button onClick={() => void logout()} className={`${SMALL} text-red-400`}>Log out</button>
                </div>
            </div>
        </div>
    );
}
