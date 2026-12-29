import type { AppBskyActorDefs, ComAtprotoLabelDefs } from '@atproto/api';

/** 'verified': a trusted source verified them (smooth tick). 'source': they are a trusted source, who can verify others (wavy seal). */
export type Tick = 'verified' | 'source';

/**
 * The blue tick (owner 2026-12-27, docs/specs/profile.md *Verification*): only what Bluesky answers, never worked out here.
 * Same rule as Bluesky's own app, where being a trusted source comes first. Having an own domain gives no tick.
 */
export const tickOf = (of?: { verification?: AppBskyActorDefs.VerificationState }): Tick | undefined =>
    of?.verification?.trustedVerifierStatus === 'valid' ? 'source' : of?.verification?.verifiedStatus === 'valid' ? 'verified' : undefined;

/** Their owner marked the account as automated: Bluesky's `bot` label, put by the account on itself (somebody else's doesn't count).
 *  `did` is asked apart because the app's `User` keeps it as `id`. */
export const isAutomated = (did: string | undefined, of?: { labels?: ComAtprotoLabelDefs.Label[] }): boolean =>
    !!did && !!of?.labels?.some((l) => l.val === 'bot' && l.src === did && !l.neg);
