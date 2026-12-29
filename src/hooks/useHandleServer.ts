import { useEffect, useSyncExternalStore } from 'react';
import { askServer, knownServer, onServerKnown, type HandleServer } from '../services/handleServer';

/** The server a handle belongs to, asked once when it isn't known (`services/handleServer.ts`). */
export const useHandleServer = (handle: string, did: string | undefined): HandleServer => {
    const server = useSyncExternalStore(onServerKnown, () => knownServer(handle));
    const isUnknown = server === undefined;
    useEffect(() => { if (isUnknown && did) void askServer(handle, did); }, [isUnknown, handle, did]);
    return server;
};
