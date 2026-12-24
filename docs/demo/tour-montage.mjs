// Puts the tour's scenes in a phone, one after another as if they were one recording, with the camera going closer to the details, and the logo at
// the end. No words outside the phone (owner 2026-12-23).
// node docs/demo/tour-montage.mjs <work dir> <out.mp4> [only every nth picture: no video, for checking]
import fs from 'node:fs';
import path from 'node:path';
import { encode } from './encode.mjs';

const [work, outFile, every = '1'] = process.argv.slice(2);
const JOIN = 16; // pictures the fade from one scene to the next takes: they end and start on the same screen, in the same phone
/** Recorded pictures left out, with a short fade over the jump, 14 pictures unless a third number says how many ([n, n]: nothing left out, only the fade). */
const CUTS = {
  home: [[662, 662], [1055, 1061, 20], [1740, 1772, 24], [1904, 1904]], // back to the comments · Night Sky · the card is the profile, its photos arrive · Replies
  explore: [[211, 211, 8], [284, 284, 8], [597, 616, 16], [641, 641], [704, 704], [752, 752, 18], [986, 1018, 18], [1112, 1112, 10], [1246, 1246], [1298, 1298, 8], [1346, 1346]], // topics · the search, Posts, gallery · the menu to My feeds · how the feed works, the words
  compose: [[296, 296, 10], [336, 336, 10], [376, 376, 10], [687, 687, 10], [760, 760, 18], [834, 834, 16], [1099, 1099, 8], [1234, 1234, 8], [1285, 1285, 8], [1424, 1424, 8]], // the emojis · posted · my profile, the new post · the links
  end: [[425, 437, 14], [514, 527, 14], [603, 615, 14], [744, 757, 20]], // Likes, Lists, History · the new post
};
let at = 0;
const clips = ['home', 'explore', 'compose', 'end'].map((name) => {
  const c = JSON.parse(fs.readFileSync(path.join(work, name + '.json'), 'utf8'));
  // Which recorded picture each picture of the video shows, and the reverse.
  const source = []; for (let s = 0; s < c.frames;) { source.push(Math.floor(s)); s += c.speeds.findLast((x) => x.f <= s)?.rate ?? 1; const cut = CUTS[name]?.find(([a, b]) => s >= a && s < b); if (cut) s = cut[1]; }
  const when = (f) => { const i = source.findIndex((s) => s >= f); return i < 0 ? source.length - 1 : i; };
  const clip = { name, start: at, source, fingers: c.fingers.map((e) => ({ ...e, f: when(e.f) })), /* closer than 1.26 the sides of the screen are cut */ camera: c.camera.map((e) => ({ ...e, zoom: Math.min(e.zoom, 1.26), f: when(e.f) })), fades: [...c.fades, ...(CUTS[name] ?? []).map(([, to, n = 14]) => [to, n])].map(([f, n]) => [when(f), n]) };
  at += source.length;
  return clip;
});
// A finger still on the screen when a scene ends lifts at the start of the next.
clips.forEach((c, i) => { const e = clips[i - 1]?.fingers.at(-1); if (e && e.type !== 'touchEnd') c.fingers.unshift({ ...e, type: 'touchStart', f: -99 }, { type: 'touchEnd', f: 5 }); });
const endAt = at - 14, total = Math.round(endAt + 150);
console.log('seconds:', (total / 60).toFixed(1), clips.map((c) => `${c.name} ${(c.start / 60).toFixed(1)}`).join(' · '));
await encode({ html: 'tour-montage.html', data: { work: 'file://' + path.resolve(work), clips, endAt, JOIN }, total, dir: path.join(work, 'final'), outFile, every: +every });
