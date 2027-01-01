import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { authorTag, filesOf, hasMarkPlace, type ReadAt } from '../../src/services/aiMarks';
import { readStore, type Store } from '../../src/utils/aiStore';
import type { Post } from '../../src/types';

const CID = 'bafkrei' + 'a'.repeat(52);
const photo = `https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:ana/${CID}@jpeg`;
const post = (text: string, tags: string[], extra: object = {}) => ({
    text, imageUrl: photo, facets: tags.map((tag) => ({ index: { byteStart: 0, byteEnd: 1 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag }] })), ...extra,
}) as unknown as Post;

describe('what the author says', () => {
    it('a clear hashtag, as it was written', () => {
        expect(authorTag(post('Night garden #AIart', ['AIart']))).toEqual({ by: 'author', tag: 'AIart' });
        expect(authorTag(post('x', ['cats', 'MadeWithAI']))).toEqual({ by: 'author', tag: 'MadeWithAI' });
    });
    it('not the subject, nor someone against it, nor a post with no picture', () => {
        for (const tags of [['ai'], ['art'], ['midjourney'], ['aiart', 'noai'], ['aiart', 'NoAIArt'], ['aiart', 'humanart']]) expect(authorTag(post('x', tags))).toBeNull();
        expect(authorTag(post('This is not AI, I painted it. #aiart', ['aiart']))).toBeNull();
        expect(authorTag(post('x', ['aiart'], { imageUrl: undefined }))).toBeNull();
    });
    it('a quote of a picture: the words of who posted the picture', () => {
        const quoted = post('mine #aiart', ['aiart']);
        expect(authorTag(post('look', [], { quotedPost: quoted }))).toEqual({ by: 'author', tag: 'aiart' });
        expect(authorTag(post('look', ['aiart'], { quotedPost: post('mine', []) }))).toBeNull();
    });
});

describe('the original files', () => {
    it('pictures and video, never a link\'s card', () => {
        expect(filesOf(post('', []))).toEqual([{ did: 'did:plc:ana', cid: CID, video: false }]);
        expect(filesOf(post('', [], { videoUrl: `https://video.bsky.app/watch/did%3Aplc%3Aana/${CID}/playlist.m3u8` }))).toEqual([{ did: 'did:plc:ana', cid: CID, video: true }]);
        expect(filesOf(post('', [], { raw: { embed: { $type: 'app.bsky.embed.external#view' } } }))).toEqual([]);
    });

    const from = (bytes: Uint8Array) => {
        const reads: number[] = [];
        const read: ReadAt = async (at, length) => { reads.push(length); return bytes.subarray(at, at + length); };
        return { read, reads };
    };
    const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/ai/${name}`, import.meta.url)));
    it.each([['ai-all.webp', true], ['ai-parts.jpg', true], ['ai-unproved.jpg', true], ['camera.jpg', true], ['plain.jpg', false]])('%s: has the place for a mark: %s', async (name, has) => {
        expect(await hasMarkPlace(from(fixture(name)).read)).toBe(has);
    });
    const box = (type: string, size: number, inside: number[] = []) => {
        const b = new Uint8Array(size);
        new DataView(b.buffer).setUint32(0, size);
        b.set([...type].map((c) => c.charCodeAt(0)), 4);
        b.set(inside, 8);
        return b;
    };
    const join = (...parts: Uint8Array[]) => new Uint8Array(parts.flatMap((p) => [...p]));
    const UUID = [0xd8, 0xfe, 0xc3, 0xd6, 0x1b, 0x0e, 0x48, 0x3c, 0x92, 0x97, 0x58, 0x28, 0x87, 0x7e, 0xc4, 0x81];
    it('a video: its boxes are jumped over, without reading what is in them', async () => {
        const marked = from(join(box('ftyp', 32), box('moov', 40_000), box('mdat', 300_000), box('uuid', 900, UUID)));
        expect(await hasMarkPlace(marked.read)).toBe(true);
        expect(marked.reads.reduce((a, b) => a + b)).toBeLessThan(17_000);
        expect(await hasMarkPlace(from(join(box('ftyp', 32), box('uuid', 900), box('mdat', 30_000))).read)).toBe(false);
    });
    it('a broken file ends the look', async () => {
        expect(await hasMarkPlace(from(new Uint8Array(20_000)).read)).toBe(false);
        expect(await hasMarkPlace(from(join(box('ftyp', 32), new Uint8Array(20_000))).read)).toBe(false);
        expect(await hasMarkPlace(from(new Uint8Array(3)).read)).toBe(false);
    });
});

describe('the signed mark', () => {
    const T = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
    const made = (type: string, action = 'c2pa.created') => ({ action, digitalSourceType: T + type });
    const manifest = (actions: object[], ingredients: object[] = []) => ({ claim_generator_info: [{ name: 'Tool' }], signature_info: { issuer: 'Maker', time: '2026-12-31T13:59:47+00:00' }, assertions: [{ label: 'c2pa.actions.v2', data: { actions } }], ingredients });
    const store = (manifests: Record<string, object>, validation_state = 'Trusted') => ({ active_manifest: 'a', manifests, validation_state }) as unknown as Store;
    const ai = 'trainedAlgorithmicMedia', mixed = 'compositeWithTrainedAlgorithmicMedia', camera = 'digitalCapture';

    it('only a known maker\'s signature counts', () => {
        expect(readStore(store({ a: manifest([made(ai)]) }))).toEqual({ by: 'mark', parts: false, tool: 'Tool', signer: 'Maker', date: '2026-12-31T13:59:47+00:00' });
        for (const state of ['Valid', 'Invalid']) expect(readStore(store({ a: manifest([made(ai)]) }, state))).toBeNull();
    });
    it('all of it: also once resized or watermarked', () => {
        const parent = { relationship: 'parentOf', active_manifest: 'b' };
        expect(readStore(store({ a: manifest([{ action: 'c2pa.opened' }, made(ai, 'c2pa.edited')], [parent]), b: manifest([made(ai)]) }))?.parts).toBe(false);
    });
    it('parts of it: a real photo edited with AI, or an AI clip among others', () => {
        expect(readStore(store({ a: manifest([made(camera), made(mixed, 'c2pa.edited')]) }))?.parts).toBe(true);
        expect(readStore(store({ a: manifest([made(camera), made(ai, 'c2pa.edited')]) }))?.parts).toBe(true);
        const clip = { relationship: 'componentOf', active_manifest: 'b' };
        expect(readStore(store({ a: manifest([{ action: 'c2pa.created' }, { action: 'c2pa.placed' }], [clip]), b: manifest([made(ai)]) }))?.parts).toBe(true);
    });
    it('a camera\'s photo has none, nor something only inspired by an AI picture', () => {
        expect(readStore(store({ a: manifest([made(camera)]) }))).toBeNull();
        expect(readStore(store({ a: manifest([made(camera)], [{ relationship: 'inputTo', active_manifest: 'b' }]), b: manifest([made(ai)]) }))).toBeNull();
    });
});
