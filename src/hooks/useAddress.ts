import { useEffect, useRef } from 'react';
import { onAddressTyped, setAddress } from '../services/backNavigation';
import { readAddress } from '../utils/address';

/** What the page was opened with, before the app changes anything. */
const first = readAddress(location.hash);

/** The address bar (owner 2026-12-27, idea 10). On a big screen it follows the post or profile that is open (`shown`, '' for
 *  the rest of the app). An address opened with the app, or written in the bar, opens what it says: on a phone too. */
export function useAddress({ ready, desktop, shown, onOpen }: {
    ready: boolean;
    desktop: boolean;
    shown: string;
    onOpen: (address: { actor: string; rkey?: string }) => void;
}) {
    const open = useRef(onOpen);
    open.current = onOpen;
    const used = useRef(false);
    useEffect(() => {
        if (!ready) return;
        if (first && !used.current) { used.current = true; open.current(first); }
        onAddressTyped((hash) => { const to = readAddress(hash); if (to) open.current(to); });
    }, [ready]);
    useEffect(() => { if (ready && (desktop || first)) setAddress(desktop ? shown : ''); }, [ready, desktop, shown]);
}
