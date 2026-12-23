// Puts the tour's scenes in a phone, one after another, with the camera going closer to the details, and the logo at
// the end. No words outside the phone (owner 2026-12-23).
// node docs/demo/tour-montage.mjs <work dir> <out.mp4> [only every nth picture: no video, for checking]
import fs from 'node:fs';
import path from 'node:path';
import { encode } from './encode.mjs';

const [work, outFile, every = '1'] = process.argv.slice(2);
const SWAP = 38; // pictures two phones take to change places
/** Recorded pictures left out, with a short fade over the jump, 14 pictures unless a third number says how many ([n, n]: nothing left out, only the fade). */
const CUTS = {
  home: [[1030, 1104, 26], [1199, 1199]], // the card becomes the profile · Replies
  explore: [[20, 20], [637, 637], [716, 716], [776, 776]], // opening Explore · results · Posts · gallery
  feeds: [[337, 337], [416, 416], [458, 458]], // the words, back, My feeds
  compose: [[74, 74], [108, 150], [280, 280, 8], [313, 313, 8], [346, 346, 8], [615, 615], [682, 682], [1182, 1182]], // the composer · waiting for the keyboard · the emojis · posted · the profile · saved
  end: [[633, 633]], // sent
};
let at = 0;
const clips = ['home', 'explore', 'feeds', 'compose', 'end'].map((name) => {
  const c = JSON.parse(fs.readFileSync(path.join(work, name + '.json'), 'utf8'));
  // Which recorded picture each picture of the video shows, and the reverse.
  const source = []; for (let s = 0; s < c.frames;) { source.push(Math.floor(s)); s += c.speeds.findLast((x) => x.f <= s)?.rate ?? 1; const cut = CUTS[name]?.find(([a, b]) => s >= a && s < b); if (cut) s = cut[1]; }
  const when = (f) => { const i = source.findIndex((s) => s >= f); return i < 0 ? source.length - 1 : i; };
  const clip = { name, start: at, source, fingers: c.fingers.map((e) => ({ ...e, f: when(e.f) })), /* closer than 1.26 the sides of the screen are cut */ camera: c.camera.map((e) => ({ ...e, zoom: Math.min(e.zoom, 1.26), f: when(e.f) })), fades: [...c.fades, ...(CUTS[name] ?? []).map(([, to, n = 14]) => [to, n])].map(([f, n]) => [when(f), n]) };
  at += source.length - SWAP / 2;
  return clip;
});
const endAt = at - 14, total = Math.round(endAt + 150);
console.log('seconds:', (total / 60).toFixed(1), clips.map((c) => `${c.name} ${(c.start / 60).toFixed(1)}`).join(' · '));
await encode({ html: 'tour-montage.html', data: { work: 'file://' + path.resolve(work), clips, endAt, SWAP }, total, dir: path.join(work, 'final'), outFile, every: +every });
