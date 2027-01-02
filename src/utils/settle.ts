/** A like, a repost or a follow: whether it is there and its record's address. */
export interface Mark { on: boolean; uri?: string }

interface Running { wanted: boolean; end: Promise<Mark & { failed: boolean }> }
const running = new Map<string, Running>();

/**
 * Puts or takes away a mark on Bluesky, **one request at a time** for each (`key`): tapped again meanwhile, the last thing asked wins
 * when the one on its way ends. The answer is how it really stays, `failed` (only to who
 * sent it) when that isn't what was asked; it never throws.
 */
export const settle = (key: string, was: Mark, wanted: boolean, add: () => Promise<{ uri: string } | undefined>, remove: (uri: string) => Promise<unknown>): Running['end'] => {
    const before = running.get(key);
    if (before) { before.wanted = wanted; return before.end.then((now) => ({ ...now, failed: false })); }
    const run: Running = { wanted, end: Promise.resolve({ ...was, failed: false }) };
    running.set(key, run);
    run.end = (async () => {
        let now = was;
        try {
            while (run.wanted !== now.on) {
                if (run.wanted) {
                    const made = await add();
                    if (!made?.uri) throw new Error('No record');
                    now = { on: true, uri: made.uri };
                } else {
                    if (!now.uri) throw new Error('No record');
                    await remove(now.uri);
                    now = { on: false };
                }
            }
            return { ...now, failed: false };
        } catch {
            return { ...now, failed: run.wanted !== now.on };
        } finally { running.delete(key); }
    })();
    return run.end;
};
