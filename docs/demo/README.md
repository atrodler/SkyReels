# Demo video

A 23-second vertical video (1080 × 1920, 60 pictures a second, no sound) of the real app, made by code. Nobody real is in it: the people are invented (`.demo` addresses don't exist on the internet), the pictures are drawn by `art.cjs`, and the app talks to the tests' fake Bluesky (`tests/mockBluesky.ts`). The app's address is not shown.

Three things differ from the app: the names of the community feeds on Explore's tiles are hidden (they are real feeds, the pictures are not theirs), about half a second of stillness is cut while the profile card becomes the profile, and three sudden screen changes get a short fade.

To make it again (needs `ffmpeg`; `W` is any empty folder outside the project):

```bash
npm run build && mkdir -p W/art && NODE_PATH=node_modules node docs/demo/art.cjs W/art video
```

```bash
ffmpeg -framerate 60 -i W/art/v%03d.jpg -c:v libvpx-vp9 -g 1 -crf 20 -b:v 0 -deadline realtime -cpu-used 6 -pix_fmt yuv420p W/art/aurora.webm
```

```bash
for s in feed profile explore; do node docs/demo/record.mjs W $s; done
```

```bash
node docs/demo/montage.mjs W W/SkyReels-demo.mp4
```

The scenes and gestures are at the end of `record.mjs` (`SCENES`); the captions and their times in `montage.mjs` (`caps`), where `skip` and `blends` count pictures of a scene: check them if the scene changes. The video itself is not kept in the repository (its size).
