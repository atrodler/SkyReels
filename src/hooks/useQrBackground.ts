import { useEffect, useState } from 'react';
import { makeQrBackground } from '../utils/qrBackground';

/** The last ones made: opening the QR again shows it at once. */
const made = new Map<string, string>();
const KEEP = 12;
const making = new Map<string, Promise<string>>();

const make = (key: string, photo: string | undefined, fallbackKey: string) => {
    let job = making.get(key);
    if (!job) {
        job = makeQrBackground(photo, fallbackKey).then((background) => {
            made.set(key, background);
            if (made.size > KEEP) made.delete(made.keys().next().value!);
            return background;
        }).finally(() => making.delete(key));
        making.set(key, job);
    }
    return job;
};

/** The QR card's background for a photo (utils/qrBackground.ts), undefined until it is made. */
export const useQrBackground = (photo: string | undefined, fallbackKey: string, enabled = true): string | undefined => {
    const key = photo || fallbackKey;
    const [done, setDone] = useState<{ key: string; background: string } | null>(null);
    useEffect(() => {
        if (!enabled || !key) return;
        const known = made.get(key);
        if (known) { setDone({ key, background: known }); return; }
        let cancelled = false;
        make(key, photo, fallbackKey).then((background) => { if (!cancelled) setDone({ key, background }); }).catch(() => {});
        return () => { cancelled = true; };
    }, [key, photo, fallbackKey, enabled]);
    return made.get(key) ?? (done?.key === key ? done.background : undefined);
};
