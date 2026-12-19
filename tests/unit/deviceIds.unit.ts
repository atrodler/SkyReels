import { describe, it, expect, beforeEach, vi } from 'vitest';

// Bluesky's app sends a device id (kept) and a session id (new after 5 minutes without use).
describe('device and session ids', () => {
  beforeEach(() => {
    vi.resetModules();
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });

  it('keeps the device id', async () => {
    const { getDeviceId } = await import('../../src/services/deviceIds');
    const id = getDeviceId();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(getDeviceId()).toBe(id);
  });

  it('keeps the session while in use, a new one after 5 minutes without use', async () => {
    const { getSessionId } = await import('../../src/services/deviceIds');
    const t = 1_000_000;
    const a = getSessionId(t);
    expect(getSessionId(t + 4 * 60_000)).toBe(a);
    expect(getSessionId(t + 8 * 60_000)).toBe(a); // 4 minutes after the last use
    expect(getSessionId(t + 13 * 60_000)).not.toBe(a);
  });

  it('only for Bluesky services, keeping the other headers', async () => {
    const { withDeviceIds } = await import('../../src/services/deviceIds');
    const init = withDeviceIds('/xrpc/app.bsky.feed.getFeed', { headers: { 'accept-language': 'es' } });
    const h = new Headers(init?.headers);
    expect(h.get('accept-language')).toBe('es');
    expect(h.get('x-atproto-device-id')).toBeTruthy();
    expect(h.get('x-atproto-session-id')).toBeTruthy();
    expect(withDeviceIds('/xrpc/com.atproto.repo.createRecord', { method: 'POST' })).toEqual({ method: 'POST' });
  });
});
