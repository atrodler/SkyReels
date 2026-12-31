import { describe, it, expect } from 'vitest';
import { problemsFrom } from '../../src/services/networkPulse';

const item = (title: string, description: string, date: string) => `<item>\n  <title>${title}</title>\n  <description>\n${description}\n  </description>\n  <pubDate>${date}</pubDate>\n</item>`;

describe('the problems of Bluesky’s status feed', () => {
    it('have a beginning and an end; planned works are not problems; one not solved goes on', () => {
        const list = problemsFrom(`<rss><channel><title>Bluesky Status</title>${[
            item('Delayed &amp; late', '    Type: Incident\n    Duration: 1 day, 2 hours and 1 minute\n\n    Dec 23 - Resolved - Solved.', 'Tue, 22 Dec 2026 23:31:38 +0000'),
            item('Upgrading', '    Type: Maintenance\n    Duration: 1 hour\n    Completed', 'Tue, 22 Dec 2026 20:00:00 +0000'),
            item('Still here', '    Type: Incident\n\n    Dec 28 - Investigating - We look into it.', 'Mon, 28 Dec 2026 18:01:26 +0000'),
        ].join('')}</channel></rss>`);
        expect(list.map((p) => [p.title, p.to === null ? null : (p.to - p.from) / 60e3])).toEqual([['Still here', null], ['Delayed & late', 26 * 60 + 1]]);
    });
});
