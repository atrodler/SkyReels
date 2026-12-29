import { useEffect, useState } from 'react';
import { agent } from '../services/atp';
import { JETSTREAM, isCreate, loadNetworkDay, getNetworkHosts, type NetworkSample, type NetworkHosts } from '../services/networkPulse';

/**
 * Trends' network card (components/search/NetworkPulse.tsx): every number is read from the network.
 * Moved out of components/search/SearchTab.tsx as it was (2026-12-19); called where its effect was.
 */
export function useNetworkPulse(isTrendsOnScreen: boolean, isAuthenticated: boolean) {
    const [networkNow, setNetworkNow] = useState<number | null>(null);
    const [networkDay, setNetworkDay] = useState<NetworkSample[]>([]);
    const [networkHosts, setNetworkHosts] = useState<NetworkHosts | null>(null);
    const [latency, setLatency] = useState<number | null>(null);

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

    // While Trends is on screen: actions per second from the live stream (records created), the
    // last 24 h (read once an hour, kept on this device), servers/accounts and the latency.
    useEffect(() => {
        if (!isTrendsOnScreen) return;
        let created = 0;
        let ws: WebSocket | null = null;
        const listen = () => {
            try {
                ws = new WebSocket(JETSTREAM);
                ws.onmessage = (m) => { if (isCreate(m.data)) created++; };
            } catch { /* no live number */ }
        };
        const stop = () => { try { ws?.close(); } catch { /* already closed */ } ws = null; };
        // The whole network's activity is about 20 MB a minute: only while someone can see it.
        const onSeen = () => { stop(); window.length = 0; created = 0; if (!document.hidden) listen(); };
        if (!document.hidden) listen();
        document.addEventListener('visibilitychange', onSeen);
        // A 3 s window keeps the number steady without hiding real changes.
        const window: number[] = [];
        const tick = setInterval(() => {
            if (document.hidden) return;
            window.push(created);
            created = 0;
            if (window.length > 3) window.shift();
            if (window.length === 3) setNetworkNow(window.reduce((a, b) => a + b, 0) / 3);
        }, 1000);
        let alive = true;
        loadNetworkDay((list) => { if (alive) setNetworkDay(list); }).catch(() => { /* the chart says it is reading */ });
        getNetworkHosts().then((h) => { if (alive) setNetworkHosts(h); }).catch(() => { /* shows --- */ });
        const ping = async () => { if (isAuthenticated && !document.hidden) { const ms = await checkLatency(); if (alive) setLatency(ms); } };
        ping();
        const latencyTimer = setInterval(ping, 10000);
        return () => {
            alive = false;
            clearInterval(tick);
            clearInterval(latencyTimer);
            document.removeEventListener('visibilitychange', onSeen);
            stop();
        };
    }, [isTrendsOnScreen, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

    return { networkNow, networkDay, networkHosts, latency };
}
