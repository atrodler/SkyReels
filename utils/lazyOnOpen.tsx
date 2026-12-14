import React, { Suspense, lazy, useState } from 'react';

type DrawerProps = { isOpen: boolean; [prop: string]: any };
type Loader = () => Promise<{ default: any }>;

const loaders: Loader[] = [];

/**
 * A drawer whose code is not part of the first download. Until it first opens it renders nothing, exactly like a
 * closed drawer; once opened it stays mounted so its closing animation and state work as before.
 * `preloadLazyDrawers()` fetches them all when the app is idle, so the first opening never waits for the network.
 */
export const lazyOnOpen = (load: Loader) => {
    let promise: ReturnType<Loader> | null = null;
    const once = () => (promise ??= load());
    loaders.push(once);
    const Inner: any = lazy(once);
    const LazyDrawer = (props: DrawerProps) => {
        const [opened, setOpened] = useState(false);
        if (props.isOpen && !opened) setOpened(true);
        if (!opened && !props.isOpen) return null;
        return <Suspense fallback={null}><Inner {...props} /></Suspense>;
    };
    return LazyDrawer;
};

/** Downloads every lazy drawer once the app has started and is idle. */
export const preloadLazyDrawers = () => {
    const run = () => loaders.forEach((l) => l().catch(() => { /* retried on open */ }));
    const idle = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => void) | undefined;
    const t = setTimeout(() => (idle ? idle(run, { timeout: 4000 }) : run()), 2500);
    return () => clearTimeout(t);
};
