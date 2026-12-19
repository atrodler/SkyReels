import { describe, expect, it } from 'vitest';
import { followLabel } from '../../src/utils/followLabel';

describe('followLabel', () => {
  it('says Follow back to someone who already follows me', () => {
    expect(followLabel(false, { viewer: { followedBy: 'at://x/app.bsky.graph.follow/1' } })).toBe('Follow back');
  });
  it('says Follow otherwise, and Following once I follow them', () => {
    expect(followLabel(false, { viewer: {} })).toBe('Follow');
    expect(followLabel(false, null)).toBe('Follow');
    expect(followLabel(true, { viewer: { followedBy: 'at://x/app.bsky.graph.follow/1' } })).toBe('Following');
  });
});
