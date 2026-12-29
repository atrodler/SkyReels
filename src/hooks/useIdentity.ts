import { useQuery } from '@tanstack/react-query';
import type { User } from '../types';
import { checkHandle, getIdentityLog, getServerState, getVerification, readVerification } from '../services/identity';
import { queryKeys } from './useQueries';

/** `networkMode: 'always'`: without a connection the checks fail and the rows say so, instead of waiting forever.
 *  Checked again when the drawer opens after this long. */
const FRESH_MS = 60_000;

/** The questions of the Network identity drawer (services/identity.ts), asked only while it is open. */
export const useIdentity = (user: User | null, isOpen: boolean) => {
    const did = user?.id ?? '';
    const enabled = isOpen && did.startsWith('did:');
    const common = { staleTime: FRESH_MS, gcTime: 5 * 60_000, retry: false, networkMode: 'always' } as const;
    const log = useQuery({ queryKey: queryKeys.identity(did, 'log'), queryFn: () => getIdentityLog(did), enabled, ...common });
    // The register's handle is the one they have now; Bluesky writes "handle.invalid" when it doesn't check out.
    const given = user?.handle.replace('@', '');
    const handle = log.data?.handle ?? (given === 'handle.invalid' ? undefined : given);
    const asked = !log.isPending; // the register first: it says which handle and which server
    const handleCheck = useQuery({
        queryKey: queryKeys.identity(did, 'handle', handle), queryFn: () => checkHandle(did, handle!), enabled: enabled && asked && !!handle, ...common,
    });
    const pds = log.data?.pds;
    const server = useQuery({
        queryKey: queryKeys.identity(did, 'server', pds), queryFn: () => getServerState(did, pds), enabled: enabled && log.isSuccess, ...common,
    });
    const verification = useQuery({ queryKey: queryKeys.identity(did, 'verification'), queryFn: () => getVerification(did), enabled, ...common });
    const all = [log, handleCheck, server, verification];
    return {
        handle: handle ?? given ?? '', log,
        // A check that failed now says so: its earlier answer may no longer be true.
        handleCheck: { ...handleCheck, data: handleCheck.isError ? undefined : handleCheck.data },
        // The profile already came with it: its row is there from the start, like the others (owner 2026-12-28), and says it when checked.
        verification: verification.isSuccess ? verification.data : user && readVerification(user.verification),
        verificationCheck: verification.isSuccess ? 'done' as const : verification.isError ? 'failed' as const : 'pending' as const,
        server: { ...server, data: server.isError ? undefined : server.data },
        isChecking: all.some((q) => q.isFetching),
        checkedAt: Math.max(...all.map((q) => Math.max(q.dataUpdatedAt, q.errorUpdatedAt))),
        checkAgain: async () => {
            const wasBroken = !log.isSuccess;
            await Promise.all([log.refetch(), verification.refetch()]);
            // After a failed register the other two start by themselves.
            if (!wasBroken) await Promise.all([handle ? handleCheck.refetch() : null, server.refetch()]);
            else if (handle) await handleCheck.refetch();
        },
    };
};
