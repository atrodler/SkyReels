import { describe, expect, it } from 'vitest';
import { readLog } from '../../src/services/identity';
import { blueskyLabel, dayText, isNewAccount, shortDid } from '../../src/utils/identityFacts';
import type { User } from '../../src/types';

const op = (at: string, handle: string, pds: string, more = {}) => ({ createdAt: at, operation: { type: 'plc_operation', alsoKnownAs: [`at://${handle}`], services: { atproto_pds: { endpoint: pds } } }, ...more });
const BSKY = 'https://bsky.social', HOST = 'https://morel.us-east.host.bsky.network', OWN = 'https://pds.kai.test';

describe('network identity', () => {
  it('reads what changed, newest first, without old handles', () => {
    const log = readLog([
      { createdAt: '2023-04-12', operation: { type: 'create', handle: 'kai.bsky.social', service: BSKY } },
      op('2023-08-01', 'kai.photo', BSKY),
      op('2023-11-20', 'kai.photo', HOST), // Bluesky moving its own machines: not theirs
      op('2024-01-01', 'kai.photo', HOST), // only the keys
      op('2024-02-01', 'stolen.test', OWN, { nullified: true }),
      op('2024-11-01', 'kai.photo', OWN),
      op('2026-03-01', 'kai.pics', OWN),
    ]);
    expect(log.changes).toEqual([{ kind: 'handle', at: '2026-03-01' }, { kind: 'to-independent', at: '2024-11-01' }, { kind: 'own-domain', at: '2023-08-01' }]);
    expect(log).toMatchObject({ handle: 'kai.pics', pds: OWN, createdAt: '2023-04-12', deleted: false });
    expect(JSON.stringify(log)).not.toContain('kai.bsky.social');
  });

  it('a deleted identity', () => {
    expect(readLog([op('2023-04-12', 'kai.photo', BSKY), { createdAt: '2024-01-01', operation: { type: 'plc_tombstone' } }]).deleted).toBe(true);
  });

  it('only Bluesky’s labels about who the account is', () => {
    const l = (src: string, val: string, more = {}) => [{ src, val, uri: 'did:plc:x', cts: '2026-01-01T00:00:00Z', ...more }] as User['labels'];
    const BLUESKY = 'did:plc:ar7c4by46qjdydhdevvrndac';
    expect(blueskyLabel(l(BLUESKY, 'impersonation'))).toBe('Impersonation');
    expect(blueskyLabel(l(BLUESKY, 'impersonation', { neg: true }))).toBeUndefined();
    expect(blueskyLabel(l(BLUESKY, 'porn'))).toBeUndefined();
    expect(blueskyLabel(l('did:plc:someone', 'scam'))).toBeUndefined();
  });

  it('dates and the short ID', () => {
    const now = Date.parse('2026-01-15T12:00:00Z');
    expect(dayText('2026-01-14T10:00:00Z', now)).toBe('Yesterday');
    expect(dayText('2025-03-10T10:00:00Z', now)).toBe('Mar 2025');
    expect(isNewAccount('2026-01-01T00:00:00Z', now)).toBe(true);
    expect(isNewAccount(undefined, now)).toBe(false);
    expect(shortDid('did:plc:k4m7qdraaaaaaaaaaat5wx2v')).toBe('did:plc:k4m7qdr…t5wx2v');
  });
});
