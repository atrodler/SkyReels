import { expect, it } from 'vitest';
import { videoLevel } from '../../src/services/aiGuess';

it.each([
    ['most of it looks like AI', [0.9995, 0.9999, 0.9706, 0.9858, 0.9994, 0.998], 'strong'],
    ['a real interview, close to it all along', Array(6).fill(0.9966), 'some'],
    ['two moments, the rest clean', [0.999, 0.998, 0.1, 0.1, 0.1, 0.1], 'some'],
    ['a single moment', [1, 0.9, 0.5, 0.1, 0.1, 0], 'none'],
    ['nothing', [0, 0, 0, 0, 0, 0], 'none'],
] as [string, number[], string][])('a video, %s', (_name, moments, level) => { expect(videoLevel(moments)).toBe(level); });
