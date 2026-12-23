# Demo videos

Two vertical videos (1080 × 1920, 60 pictures a second, no sound) of the real app, made by code:

- **The short one** (23 s, with captions): `record.mjs` + `montage.mjs`.
- **The tour** (almost every section of the app, no words outside the phone — owner 2026-12-23): `tour.mjs` + `tour-montage.mjs`.

Nobody real is in them: the people are invented (`.demo` addresses don't exist on the internet), the pictures are drawn by `art.cjs`, and the app talks to the tests' fake Bluesky (`tests/mockBluesky.ts`). The app's address is not shown.

What differs from the app: the names of the community feeds on Explore's tiles are hidden (they are real feeds, the pictures are not theirs), the still moment while the profile card becomes the profile is cut, a few sudden screen changes get a short fade, and writing in Edit Profile is sped up.

To make them again (needs `ffmpeg`; `W` is any empty folder outside the project). First the pictures, for both:

```bash
npm run build && mkdir -p W/art && NODE_PATH=node_modules node docs/demo/art.cjs W/art video
```

```bash
ffmpeg -framerate 60 -i W/art/v%03d.jpg -c:v libvpx-vp9 -g 1 -crf 20 -b:v 0 -deadline realtime -cpu-used 6 -pix_fmt yuv420p W/art/aurora.webm
```

The short one:

```bash
for s in feed profile explore; do node docs/demo/record.mjs W $s; done
```

```bash
node docs/demo/montage.mjs W W/SkyReels-demo.mp4
```

The tour (about 20 minutes: its pictures are bigger, for the close-ups):

```bash
for s in home explore feeds compose end; do node docs/demo/tour.mjs W $s & done; wait
```

```bash
node docs/demo/tour-montage.mjs W W/SkyReels-tour.mp4
```

Every script takes a last number to check quickly: `20` makes only every 20th picture.

`stage.mjs` is what both recordings share (the page's clock, the finger, the camera, speed), `encode.mjs` what both montages share. The scenes and gestures are `SCENES` at the end of `record.mjs` and `tour.mjs`; `skip` and `blends` (`montage.mjs`) and `CUTS` (`tour-montage.mjs`) count pictures of a scene: check them if the scene changes. The videos themselves are not kept in the repository (their size).
