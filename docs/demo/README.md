# Demo videos

Two vertical videos (1080 × 1920, 60 pictures a second, no sound) of the real app, made by code:

- **The short one** (23 s, with captions): `record.mjs` + `montage.mjs`.
- **The tour** (almost every section of the app, no words outside the phone — owner 2026-12-23): `tour.mjs` + `tour-montage.mjs`.

Nobody real is in them: the people are invented, and the app talks to the tests' fake Bluesky (`tests/mockBluesky.ts`). The app's address is not shown.

The tour is version 3. Version 2 (owner's feedback, 2026-12-24): one phone all along; social pills on the posts; full screen; another feed from the Home pill; the post's ⋯ menu; a like on a reply that isn't the author's, with the Author tag in sight; Edit Profile at normal speed; every Library tab. Version 3 (same day): the owner found version 2's drawn pictures "childish and made by AI" and saw blinking (Edit Profile, the Library), so:

- **Real photos and videos** (`photos.mjs`): photos given by Unsplash as CC0 and two CC0 videos, from Wikimedia Commons, with no recognisable faces; the script checks that each one is CC0. Profile photos are cut from the same photos. The short video still uses the drawings of `art.cjs`.
- **No blinking**: the browser sometimes gave a picture with parts not yet drawn, so each picture is taken until two in a row are the same (`stage.mjs`), and the text cursor doesn't blink.

The people's handles are `…skyreels.social` (name + server pill) or a domain (verified pill). Nobody had those handles on Bluesky that day; check again before making a new video (`com.atproto.identity.resolveHandle`), and never use a `…bsky.social` name that resolves.

What differs from the app, only in the recording (`stage.mjs`): the names of the community feeds on Explore's tiles are hidden (they are real feeds, the pictures are not theirs); `skyreels.social` counts as a known server; the profile card grows to the full profile without the jump it has in the app, a bit slower, and the still moment before its photos is cut; screens the app changes at once get a short fade.

To make them again (needs `ffmpeg`; `W` is any empty folder outside the project). First the pictures. For the short one:

```bash
npm run build && mkdir -p W/art && NODE_PATH=node_modules node docs/demo/art.cjs W/art video
```

```bash
ffmpeg -framerate 60 -i W/art/v%03d.jpg -c:v libvpx-vp9 -g 1 -crf 20 -b:v 0 -deadline realtime -cpu-used 6 -pix_fmt yuv420p W/art/aurora.webm
```

```bash
ffmpeg -framerate 60 -i W/art/w%03d.jpg -c:v libvpx-vp9 -g 1 -crf 20 -b:v 0 -deadline realtime -cpu-used 6 -pix_fmt yuv420p W/art/waves.webm
```

The short one:

```bash
for s in feed profile explore; do node docs/demo/record.mjs W $s; done
```

```bash
node docs/demo/montage.mjs W W/SkyReels-demo.mp4
```

The tour: its photos (Commons gives them slowly, about 40 minutes; run it again if it stops; behind a proxy, with `NODE_USE_ENV_PROXY=1`), then its scenes (about an hour):

```bash
npm run build && node docs/demo/photos.mjs W
```

```bash
for s in home explore compose end; do node docs/demo/tour.mjs W $s & done; wait
```

```bash
node docs/demo/tour-montage.mjs W W/SkyReels-tour.mp4
```

The pictures of the main `README.md` (`docs/images/`, one minute; the same photos, people and posts; to do again when a screen changes much):

```bash
npm run build && node docs/demo/tour.mjs W readme && node docs/demo/readme.mjs W
```

Every script takes a last number to check quickly: `20` makes only every 20th picture.

`stage.mjs` is what both recordings share (the page's clock, the finger, the camera, speed), `encode.mjs` what both montages share. The scenes and gestures are `SCENES` at the end of `record.mjs` and `tour.mjs`; `skip` and `blends` (`montage.mjs`) and `CUTS` (`tour-montage.mjs`) count pictures of a scene: check them if the scene changes. The videos themselves are not kept in the repository (their size).
