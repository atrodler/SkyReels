import { useEffect, useState } from 'react';
import { agent } from '../services/atp';
import { measureNow, loadNetworkDay, getNetworkHosts, type NetworkSample, type NetworkHosts } from '../services/networkPulse';

/**
 * Trends' network card (components/search/NetworkPulse.tsx): every number is read from the network.
 * Moved out of components/search/SearchTab.tsx as it was (2026-12-19); called where its effect was.
 */
export function useNetworkPulse(isTrendsOnScreen: boolean, isAuthenticated: boolean) {
    const [networkNow, setNetworkNow] = useState<number | null>(null);
    const [networkDay, setNetworkDay] = useState<NetworkSample[]>([]);
    const [networkHosts, setNetworkHosts] = useState<NetworkHosts | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [isMeasuring, setIsMeasuring] = useState(false);
    /** When `networkNow` was measured (ms). */
    const [measuredAt, setMeasuredAt] = useState<number | null>(null);
    const [round, setRound] = useState(0);

    const checkLatency = async () => {
        const start = performance.now();
        try {
            // Use resolveHandle instead of getProfile for a faster, lighter check
            await agent.resolveHandle({ handle: 'bsky.app' });
        } catch (e) {
            // If resolving standard handle fails, network might be down
        }
        const end = performance.now();
        return Math.round(end - start);
    };

    // Read once each time Trends comes on screen, and when it is refreshed; then nothing moves and nothing is asked
    // (owner 2026-12-30: the live stream is the whole network's activity, about 20 MB a minute).
    useEffect(() => {
        if (!isTrendsOnScreen) return;
        let alive = true;
        setIsMeasuring(true);
        const stopMeasuring = measureNow((rate) => {
            if (rate !== null) { setNetworkNow(rate); setMeasuredAt(Date.now()); }
            setIsMeasuring(false);
        });
        loadNetworkDay((list) => { if (alive) setNetworkDay(list); }).catch(() => { /* the chart says it is reading */ });
        getNetworkHosts().then((h) => { if (alive) setNetworkHosts(h); }).catch(() => { /* shows --- */ });
        if (isAuthenticated) checkLatency().then((ms) => { if (alive) setLatency(ms); });
        return () => { alive = false; stopMeasuring(); setIsMeasuring(false); };
    }, [isTrendsOnScreen, isAuthenticated, round]); // eslint-disable-line react-hooks/exhaustive-deps

    /** Pull to refresh on Trends: every number again. */
    const refresh = () => setRound((n) => n + 1);

    return { networkNow, networkDay, networkHosts, latency, isMeasuring, measuredAt, refresh };
}
