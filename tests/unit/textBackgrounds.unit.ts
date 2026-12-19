import { describe, expect, it } from 'vitest';
import { TEXT_BACKGROUNDS, textBackgroundFor, textInkFor } from '../../src/utils/textFonts';

// Text posts' backgrounds (owner 2026-12-17, design "B · Stone"): sober colours; a choice saved with the first,
// more colourful ones moves to the sober colour in its place.
describe('text post backgrounds', () => {
  it('a choice saved with an old colour moves to its sober one', () => {
    expect(textBackgroundFor('navy').id).toBe('steel');
    expect(textBackgroundFor('butter').id).toBe('bone');
    expect(textBackgroundFor('graphite').id).toBe('graphite');
    expect(textBackgroundFor('nothing-like-this').id).toBe('graphite');
  });
  it('dark ones take white words, light ones black words', () => {
    for (const b of TEXT_BACKGROUNDS.dark) expect(textInkFor(b.color).light).toBe(false);
    for (const b of TEXT_BACKGROUNDS.light) expect(textInkFor(b.color).light).toBe(true);
  });
});
