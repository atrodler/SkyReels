import { Suspense, lazy, useState, type ComponentType } from 'react';
import { loadPart } from './newVersion';

type DrawerProps = { isOpen: boolean };
type Loader<P> = () => Promise<{ default: ComponentType<P> }>;

const loaders: (() => Promise<unknown>)[] = [];

/**
 * A drawer whose code is not part of the first download. Until it first opens it renders nothing, exactly like a
 * closed drawer; once opened it stays mounted so its closing animation and state work as before.
 * `preloadLazyDrawers()` fetches them all when the app is idle, so the first opening never waits for the network.
 */
export const lazyOnOpen = <P extends DrawerProps>(load: Loader<P>) => {
    let promise: ReturnType<Loader<P>> | null = null;
    const once = () => (promise ??= loadPart(load).catch((error) => { promise = null; throw error; }));
    loaders.push(once);
    const Inner = lazy(once) as unknown as ComponentType<P>;
    const LazyDrawer = (props: P) => {
        const [opened, setOpened] = useState(false);
        if (props.isOpen && !opened) setOpened(true);
        if (!opened && !props.isOpen) return null;
        return <Suspense fallback={null}><Inner {...props} /></Suspense>;
    };
    return LazyDrawer;
};

const desktopLoaders: (() => Promise<unknown>)[] = [];
/** A part that only big screens use; `preloadDesktopParts()` fetches them ahead there, never on a phone. */
export const desktopPart = <P extends object>(load: Loader<P>) => {
    const ask = () => loadPart(load);
    desktopLoaders.push(ask);
    return lazy(ask) as unknown as ComponentType<P>;
};

/** Once the app has started and is idle. */
const fetchAhead = (list: (() => Promise<unknown>)[]) => {
    const run = () => list.forEach((l) => l().catch(() => { /* retried on open */ }));
    // Not in every browser (Safari): `window.requestIdleCallback` may be missing.
    const idle = (window as Partial<Pick<Window, 'requestIdleCallback'>>).requestIdleCallback;
    const t = setTimeout(() => (idle ? idle(run, { timeout: 4000 }) : run()), 2500);
    return () => clearTimeout(t);
};

/** Downloads every lazy drawer, so that the first opening never waits for the network. */
export const preloadLazyDrawers = () => fetchAhead(loaders);
/** The same with what only big screens use (owner 2027-01-01: the magnifier's code came on its first click, and with the
 *  connection lost just then the page was left black). */
export const preloadDesktopParts = () => fetchAhead(desktopLoaders);
