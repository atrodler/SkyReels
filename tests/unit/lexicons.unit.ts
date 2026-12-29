import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { schemas } from '@atproto/api';
import { describe, expect, it } from 'vitest';
import { trimLexicons, type Lexicon } from '../../scripts/trim-lexicons';

const root = path.resolve(import.meta.dirname, '../..');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => f.isDirectory() ? files(path.join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(dir, f.name)] : []);
const code = [...files(path.join(root, 'src')), ...['agent', 'atp-agent'].map((f) => path.join(root, `node_modules/@atproto/api/dist/${f}.js`))]
    .map((f) => readFileSync(f, 'utf8')).join('\n');

const all = structuredClone(schemas) as unknown as Lexicon[];
const trimmed = trimLexicons(all);
const kept = new Set(trimmed.map((l) => l.id));

describe("the app's copy of Bluesky's API", () => {
    it('is much smaller than the whole', () => {
        expect(JSON.stringify(trimmed).length).toBeLessThan(JSON.stringify(all).length / 2);
    });

    it('has every address the app and the library ask for', () => {
        // `agent.app.bsky.feed.getPosts(`, `agent.app.bsky.feed\n.post.create(`, 'com.atproto.repo.uploadBlob'
        // A `.defs` is no address, only what others are made of (the next test).
        const used = all.map((l) => l.id).filter((id) => new RegExp(`\\b${id.split('.').join('\\s*\\??\\.\\s*')}\\b`).test(code) && !id.endsWith('.defs'));
        expect(used.length).toBeGreaterThan(100);
        expect(used.filter((id) => !kept.has(id))).toEqual([]);
    });

    it('has whatever the ones it keeps name', () => {
        // Only what is looked up: `ref` and `refs` (a report's reasons are names without a description to read).
        const named: string[] = [];
        JSON.stringify(trimmed, (key, value) => { if (key === 'ref' && typeof value === 'string') named.push(value); if (key === 'refs' && Array.isArray(value)) named.push(...value); return value; });
        const known = new Set(all.map((l) => l.id));
        const ids = named.map((n) => n.replace(/^lex:/, '').split('#')[0]);
        expect(ids.length).toBeGreaterThan(100);
        expect(ids.filter((id) => known.has(id) && !kept.has(id))).toEqual([]);
    });
});
