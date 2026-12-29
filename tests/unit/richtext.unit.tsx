import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { linkifyText } from '../../src/utils/richtext';

const html = (nodes: React.ReactNode) => renderToStaticMarkup(<>{nodes}</>);
/** A facet over `part` inside `text`, in UTF-8 bytes as Bluesky counts them. */
const facet = (text: string, part: string, feature: any) => {
    const enc = new TextEncoder();
    const at = text.indexOf(part);
    const byteStart = enc.encode(text.slice(0, at)).length;
    return { index: { byteStart, byteEnd: byteStart + enc.encode(part).length }, features: [feature] };
};

describe('linkifyText with facets (byte offsets)', () => {
    it('cuts at the right place after emojis and accents', () => {
        const text = 'Olé 🎉🎉 mira https://example.com/a ok';
        const out = html(linkifyText(text, undefined, [facet(text, 'https://example.com/a', { $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com/a' })]));
        expect(out).toContain('Olé 🎉🎉 mira <a href="https://example.com/a"');
        expect(out).toContain('>https://example.com/a</a> ok');
    });
    it('mentions and tags call back with the DID of the account / the tag', () => {
        const text = 'hi @bo.test #cats';
        const onHandle = vi.fn(), onTag = vi.fn();
        const nodes = linkifyText(text, onHandle, [
            facet(text, '@bo.test', { $type: 'app.bsky.richtext.facet#mention', did: 'did:plc:bo' }),
            facet(text, '#cats', { $type: 'app.bsky.richtext.facet#tag', tag: 'cats' }),
        ], onTag) as React.ReactElement<any>[];
        const stop = { stopPropagation() {} };
        nodes.filter((n) => typeof n === 'object').forEach((n) => n.props.onClick(stop));
        expect(onHandle).toHaveBeenCalledWith('did:plc:bo');
        expect(onTag).toHaveBeenCalledWith('#cats');
    });
    it('a link facet to a non-web address is not clickable', () => {
        const text = 'see this';
        const out = html(linkifyText(text, undefined, [facet(text, 'this', { $type: 'app.bsky.richtext.facet#link', uri: 'javascript:alert(1)' })]));
        expect(out).toContain('href="#"');
        expect(out).not.toContain('javascript:');
    });
});

describe('linkifyText without facets', () => {
    it('finds links, bare domains, handles and tags', () => {
        const out = html(linkifyText('Read www.example.org/x, or bsky.app! @ana.test #news'));
        expect(out).toContain('href="https://www.example.org/x"');
        expect(out).toContain('href="https://bsky.app"');
        expect(out).toContain('>@ana.test</span>');
        expect(out).toContain('>#news</span>');
    });
    it('keeps a tag whole when it has accents', () => {
        expect(html(linkifyText('Mira #fotografía_2, ya'))).toContain('>#fotografía_2</span>, ya');
    });
    it('leaves plain text as it is', () => {
        expect(html(linkifyText('Just words.'))).toBe('Just words.');
        expect(linkifyText('')).toBeNull();
    });
});
