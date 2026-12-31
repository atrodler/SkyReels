import { describe, it, expect } from 'vitest';
import type { AppBskyFeedDefs } from '@atproto/api';
import { coverFrom } from '../../src/services/trendCovers';

const post = (uri: string, title: string, likeCount = 0, more: object = {}) => ({
    likeCount, embed: { $type: 'app.bsky.embed.external#view', external: { uri, title, description: '', thumb: uri } }, ...more,
}) as unknown as AppBskyFeedDefs.PostView;
const topic = { topic: 'x', displayName: 'Trump imposes tariff on copper imports', description: 'A 15% levy on refined copper starts January 1; copper prices jumped.' };
const good = 'Copper prices surge as Trump puts 15% tariff on refined product';

describe('the cover of a topic', () => {
    it('is the one of a known outlet that speaks of it', () => {
        expect(coverFrom(topic, [post('https://blog.example.com/1', good, 99), post('https://www.cnbc.com/2', good)])).toEqual({ image: 'https://www.cnbc.com/2', outlet: 'CNBC' });
    });
    it('is never one that speaks of something else, nor a labelled post, nor a posted photo', () => {
        expect(coverFrom(topic, [
            post('https://cnn.com/1', 'Copper found in a garden', 500), post('https://cnn.com/2', good, 5, { labels: [{ val: 'porn' }] }),
            { likeCount: 900, embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'x' }] } } as unknown as AppBskyFeedDefs.PostView,
        ])).toBeNull();
    });
    it('is not fooled by an address that looks like an outlet', () => {
        expect(coverFrom(topic, [post('https://cnbc.com.example.org/2', good), post('https://notcnbc.com/2', good)])).toBeNull();
    });
    it('reads names with points and accents', () => {
        const nsa = { topic: 'x', displayName: 'NSA warns AI threatens encryption', description: 'The agency warns about messaging and encryption.' };
        expect(coverFrom(nsa, [post('https://nytimes.com/1', 'N.S.A. Warns of A.I.’s Threat to Encryption for Messaging')])?.outlet).toBe('The New York Times');
    });
});
