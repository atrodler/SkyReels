import type { AppBskyActorDefs } from '@atproto/api';

/**
 * The blue tick (owner 2026-12-27, docs/specs/profile.md *Verification*): only what Bluesky answers, never worked out here.
 * Same rule as Bluesky's own app: verified by a trusted source, or a trusted source itself. Having an own domain gives no tick.
 */
export const isVerified = (of?: { verification?: AppBskyActorDefs.VerificationState }): boolean =>
    of?.verification?.verifiedStatus === 'valid' || of?.verification?.trustedVerifierStatus === 'valid';
