import { useSyncExternalStore } from 'react';

/**
 * My own account turned off somewhere else (owner 2027-01-02): 'deactivated' by its owner or 'suspended' by Bluesky's
 * moderation. `services/atp.ts` finds out; Home says it (`components/app/AccountOff.tsx`), `requireAccount` stops what it can't do.
 */
export type OffStatus = 'deactivated' | 'suspended';

let off: OffStatus | null = null;
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

export const accountOff = () => off;
export const setAccountOff = (status: OffStatus) => { if (off === status) return; off = status; listeners.forEach((tell) => tell()); };
export const useAccountOff = () => useSyncExternalStore(subscribe, accountOff);

/** Why Bluesky refused an account (AccountDeactivated / AccountTakedown), from an error's name and message. */
export const offStatusOf = (e: unknown): OffStatus | undefined => {
    const err = e as { error?: string; message?: string } | null | undefined;
    const said = `${err?.error || ''} ${err?.message || ''}`;
    if (/AccountDeactivated|deactivated/i.test(said)) return 'deactivated';
    if (/AccountTakedown|takendown|taken down|suspended/i.test(said)) return 'suspended';
    return undefined;
};
