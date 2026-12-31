import { useEffect, useState } from 'react';
import { agent } from '../services/atp';
import { measureNow, loadNetworkDay, getNetworkHosts, type NetworkSample, type NetworkHosts } from '../services/networkPulse';

/** The numbers of Settings → Network Status (components/settings/NetworkPage.tsx), read from the network once, when the page opens. */
export function useNetworkPulse() {
    const [networkNow, setNetworkNow] = useState<number | null>(null);
    const [networkDay, setNetworkDay] = useState<NetworkSample[]>([]);
    const [networkHosts, setNetworkHosts] = useState<NetworkHosts | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [isMeasuring, setIsMeasuring] = useState(false);
    /** When `networkNow` was measured (ms). */
    const [measuredAt, setMeasuredAt] = useState<number | null>(null);

    const checkLatency = async () => {
        const start = performance.now();
        try {
            // Use resolveHandle instead of getProfile for a faster, lighter check
            await agent.resolveHandle({ handle: 'bsky.app' });
        } catch {
            // If resolving standard handle fails, network might be down
        }
        const end = performance.now();
        return Math.round(end - start);
    };

    // Read once; then nothing moves and nothing is asked (owner 2026-12-30: the live stream is about 15 MB a minute).
    useEffect(() => {
        let alive = true;
        setIsMeasuring(true);
        const stopMeasuring = measureNow((rate) => {
            if (rate !== null) { setNetworkNow(rate); setMeasuredAt(Date.now()); }
            setIsMeasuring(false);
        });
        loadNetworkDay((list) => { if (alive) setNetworkDay(list); }).catch(() => { /* the chart says it is reading */ });
        getNetworkHosts().then((h) => { if (alive) setNetworkHosts(h); }).catch(() => { /* shows --- */ });
        checkLatency().then((ms) => { if (alive) setLatency(ms); });
        return () => { alive = false; stopMeasuring(); setIsMeasuring(false); };
    }, []);

    return { networkNow, networkDay, networkHosts, latency, isMeasuring, measuredAt };
}
