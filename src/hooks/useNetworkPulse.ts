import { useEffect, useState } from 'react';
import {
    getNetworkHosts, loadNetworkDay, loadProblems, loadServices, loadYesterday,
    type NetworkHosts, type NetworkProblem, type NetworkSample, type ServiceAnswer,
} from '../services/networkPulse';

/**
 * The numbers of Settings → Network Status (components/settings/NetworkPage.tsx): read from the network once, when the page opens or
 * its button is pressed; then nothing moves and nothing is asked (owner 2026-12-30). Leaving stops what is still being read.
 */
export function useNetworkPulse() {
    const [day, setDay] = useState<NetworkSample[]>([]);
    const [yesterday, setYesterday] = useState<number | null>(null);
    const [services, setServices] = useState<ServiceAnswer[] | null>(null);
    /** Bluesky's status page: 'failed' when it can't be read. */
    const [status, setStatus] = useState<{ says: string; problems: NetworkProblem[] } | 'failed' | null>(null);
    const [hosts, setHosts] = useState<NetworkHosts | 'failed' | null>(null);
    /** When everything was read (ms); null while reading. */
    const [readAt, setReadAt] = useState<number | null>(null);
    const [round, setRound] = useState(0);

    useEffect(() => {
        const leaving = new AbortController(), { signal } = leaving;
        const show = <T,>(set: (value: T) => void) => (value: T) => { if (!signal.aborted) set(value); };
        setReadAt(null);
        // First how long each one takes to answer, with nothing else on the way.
        const reading = loadServices(signal).then(show(setServices)).then(() => Promise.all([
            loadNetworkDay(show(setDay), signal),
            loadYesterday(signal).then(show(setYesterday)),
            loadProblems(signal).then(show(setStatus), () => show(setStatus)('failed')),
            getNetworkHosts(signal).then(show(setHosts), () => show(setHosts)('failed')),
        ]));
        reading.then(() => show(setReadAt)(Date.now()));
        return () => leaving.abort();
    }, [round]);

    return { day, yesterday, services, status, hosts, readAt, readAgain: () => setRound((n) => n + 1) };
}
