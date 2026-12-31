# Post composer (dock "+")

The post composer, opened from the dock's "+" (and "Quote" on a post). Goal (owner 2026-12-10): everything Bluesky's composer does, in SkyReels' own glass look. Built step by step.

> **Protected (owner):** the composer's details, the two bottom rows of buttons and the design for adding a post to a thread must not change. Only optimizations with no change in look or behaviour.

**Code:** `src/components/composer/` (`CreatePostModal.tsx` the composer, `StartScreen.tsx`, `SubDrawer.tsx`, `CropEditor.tsx`, `GifPicker.tsx`), `createPost` in `src/services/atp.ts`, `src/services/gifs.ts`, `src/utils/drafts.ts`, `src/utils/fitImage.ts`, `src/components/drawers/EmojiDrawer.tsx`.
**Final design (1.0):** `docs/design/composer/` (`composer.png`, `composer-2.png`). **Design rounds:** `docs/history/design/composer/`: round 1 (`options-1.png`, all screens), round 2 (`options-2.png`, the main screen after feedback), later rounds named below.

## First screen (built 2026-12-15)

Design: `docs/history/design/composer/video-3.png` (round 7; rounds 5–6, `video-1.png` / `video-2.png`, were not chosen). **The composer below stays exactly as it was** (owner 2026-12-15: its details, the two bottom rows and the thread "+" must not change); this screen only comes before it. `src/components/composer/StartScreen.tsx`, `[data-composer-start]`.

- The "+" opens it **at the composer's half height** (owner 2026-12-15; the buttons share the room there — upload 3 parts, the row 2 — up to 200 / 130 px when there is more, so they fit even at the 360 px minimum): **Cancel** top left, **Drafts** top right (the same pills as the composer's header; no Post), a big blue **Upload video or photos** (the phone's gallery: pictures or a video, like the composer's picture button), **Record video** and **Take picture** side by side under it (`capture="environment"`: the camera on a phone, the file picker on a computer), and **Skip to composer** as a button at the bottom right (`[data-start-skip]`). On big screens Record video / Take picture open the computer's camera (`docs/specs/desktop.md`, *The camera*); phones, their own camera app.
- Skip to composer → the composer, empty, at the same half height and **without the keyboard** (the text box is not focused). Media picked or shot → the composer with it already in (`handleFileSelect`, so Bluesky's rules apply: one video or up to 4 pictures). A draft chosen from Drafts → the composer with the draft. A cancelled picker stays on this screen.
- It is skipped for a quote and when something is still being written (e.g. after back). Cancel / back / dragging the top bar down close it.


- **Header** keeps its old height (`py-4`): Cancel · Drafts · Post. **The three share Post's pill shape** (owner 2026-12-13, `docs/history/design/composer/options-4.png` "B", `HEADER_PILL`: 32 px tall, 14 px bold, no icons): Cancel tinted red, Drafts tinted white, Post solid white. To also *look* the same size (owner 2026-12-13): Post has no white glow, the tinted ones a clearer border (red-400/60, white/30). A thin grabber line (36×4 px) sits in the header's top padding (`[data-composer-grabber]`). Dragging the header up = full height, down = smaller again, or close (asks about the draft when there is text). Tapping the grabber toggles the height. Small: 50% (min 360 px). **Full height ends just under the top pill** (`calc(100% - 52px - safe area)`, owner round 3). It grows to full height by itself when media is added or the keyboard opens.
- **Keyboard (round 3):** the sheet sits on the keyboard (`useKeyboardInset`, the visual viewport) and takes the full height; the header, the tools line and the bottom line always stay visible, only the posts scroll (`[data-composer-body]`).
- **"Drafts"** sits right next to "Post". "Post" becomes "Post all" in a thread; disabled while any post is over 300 characters.
- **Text** is 16 px (round 3: smaller than the old 18); other posts of the thread 15 px. The post being written takes all the free room when it is the last one (it grows with the text; `flex-[1_0_auto]`, measured with flex off). With media under the text, the free room below still focuses the text box.
- **Thread:** the line from your picture ends in a see-through "+" circle the size of the picture (40 px, `[data-add-thread]`, disabled while the post is empty); a new post goes right after the one being written. **Every post can be edited again** (tap it: `Edit post n`) **or deleted** (✕ on its right: `Delete post n`), round 3. The others show dimmed with small thumbnails.
- **Media:** up to 4 pictures or 1 video (Bluesky's rule). **A video shows its length** at its bottom right (`[data-video-length]`, m:ss, read from the video); **over Bluesky's 3 minutes it is red** and a notice says the video is too long (owner 2026-12-15; Post is not blocked). Each picture has **+ALT** (top left, green ✓ALT when done), **crop** and ✕ (top right); videos have ALT and ✕. Removing a picture used to crash the app (previews and files went out of step): each picture now keeps its own preview address (`Media`).
- **GIFs (round 3; KLIPY since 2026-12-13):** the GIF button opens the picker: no title (owner 2026-12-13): the search box at the very top says **"Search a GIF from KLIPY"** (`SubDrawer label`, read out only), categories Trending · Happy · LOL · Love · Sad · Wow · Angry · Yes · No · Thank you · Dance · Excited · Hugs · Cats — since 2026-12-20 (owner, option A, `docs/history/design/gif-picker/options-1.png`) shown as 34 px white round icons (trend, smile, laugh, heart, frown, sparkles, angry, thumbs up / down, hand-heart, music, party, hug, cat; the chosen one white with a black icon; each read out by its name), two columns; **the header (search box and categories) is frosted glass** (`[data-gif-header]`, owner 2026-12-29, like the emoji drawer's): the GIFs pass behind it up to the drawer's top, and at rest start 8 px under it (its height is measured), more load at the end, "Powered by KLIPY". **KLIPY** (`src/services/gifs.ts`): its Tenor-style API `https://api.klipy.com/v2/featured|search?key=…` (`media_formats` mediumgif / tinygif / gifpreview with `dims`, pages by `pos` ← `next`; `registershare` when one is picked). KLIPY's docs can't be read from cloud sessions: the shape comes from Zulip's and Fluxer's KLIPY code; if the real answer differs, check `mapGif`. The owner's key is in the code (`APP_KEY`; a GIF key always ships inside the app, so it isn't secret); `VITE_KLIPY_API_KEY` replaces it. Posted like Bluesky's app posts GIFs: an external link to the .gif file with `?hh=&ww=` (`gifLink`), the still as thumbnail and "Alt: …" as description; a GIF also has ALT. GIF and pictures exclude each other. CSP `connect-src` allows `api.klipy.com` / `*.klipy.com` (the still is fetched to upload it as the thumbnail). The same picker is in the comments drawer (`docs/specs/drawers.md`).
- **Tools line:** pictures/video (a picture with a play triangle, `ImagePlay`, so it also says "video"; owner 2026-12-15, round 8 "M1") · GIF · emoji · language chip (first language + "+n") · the **number of characters left, always shown** (grey; orange at 20 left; red negative over) left of a ring counting the **300 graphemes** per post.
- **Bottom line:** who can interact (`[data-interaction-button]`) · **"Labels"** on the right, only with media or a GIF.

**Big screens** (2026-12-27): photos or a video can be dropped over the composer or pasted (`desktop.md`, *Round of the ten ideas*). Its look is the same.

## Secondary drawers (round 3)

Who can interact, Language, Labels, ALT text, Drafts and GIFs open as **secondary drawers** (`src/components/composer/SubDrawer.tsx`, `[data-composer-panel=…]`): only as tall as their content, with the post menu's look (`ContextMenuDrawer`: `bg-[#0a0a0a]/60` glass, 35 px corners, handle, `bg-white/5` rounded groups), drag down / tap outside / back to close, sitting on the keyboard. Back steps: `createPostSettings`, `createPostConfirm`, `createPostLabels`, `createPostLanguage`, `createPostDrafts`, `createPostAlt`, `createPostGif`, `createPostCrop`, `createPostEmoji`.

- **Who can interact** (really applied now): Anyone / Nobody, or any mix of your followers, people you follow, people you mention and your lists (`getMyLists`) → the first post's threadgate; "Allow quote posts" → postgate; "Use these settings for my next posts" saves them as Bluesky's defaults (`savePostInteractionDefaults`). It starts from the account's defaults (`getPostInteractionDefaults`); if those can't be read and nothing is touched, Settings' defaults are applied as before.
- **Labels** ("Add a content warning"): one adult level (Suggestive `sexual` / Nudity `nudity` / Adult `porn`, tap again to clear) and/or Graphic media → the post's self-labels; removed when the media goes.
- **Language:** up to 3, Recent on top (`skyreels_recent_post_langs`), search. The list is one rounded box whose inside scrolls (sticky section titles), so its corners stay round (round 3). Starts with Settings → post language, else the device's language, else English.
- **ALT text:** the picture, Bluesky's note "Alt text describes images for blind and low-vision users, and helps give context to everyone." (`[data-alt-warning]`, a blue box as tall as the picture beside it, down to the text box — owner 2026-12-17), up to 2000 characters, Save.
- **Crop editor** (`src/components/composer/CropEditor.tsx`, full screen): Free · 1:1 · 4:5 · 3:4 · 16:9, drag the box or its corners, rotate 90°, flip; Done makes a new picture file (PNG stays PNG, others JPEG).
- **"Save this post as a draft?"** (owner 2026-12-15, `docs/history/design/composer/draft-dialog.png` "B", a little smaller and less see-through): not a drawer but a small card (272 px, `bg-zinc-900/90`, faint red edge and glow) **centred inside the composer**, which dims behind it (`bg-black/60`); a red warning triangle **top left** with a short text beside it, "Save this post as draft?" and, in two lines, "You can finish it later from Drafts." / "Discard deletes it." (owner: fill the width, no lone words), **Discard** (red) and **Save draft** (white) side by side, **Keep editing** under them; a tap outside or back = Keep editing. It pops in and out like Repost's dialog.
- **Drafts** (`src/utils/drafts.ts`, IndexedDB `skyreels_drafts`, on this device, pictures/videos, ALT texts and GIFs included): Cancel with something written asks Save draft · Discard · Keep editing. The list shows thumbnail, text, date, kind; 🗑 deletes; tapping one loads the whole thread (what was on screen is saved as a draft first) and takes it out of the list while it is being written again. With nothing written, Drafts on the first screen opens the same list.
- **Emojis as pictures** (owner 2026-12-31: "son los emojis en sí mismos los que se tardan en cargar"; still slow on their computer while the GIF drawer, with the same glass, was not): an emoji is a letter of the device's font, on a computer a drawing in curves worked out again when it comes on screen. Measured on Chrome's graphics-card path: 214 ms of drawing in one scroll as letters, 5 ms as pictures (the GIF drawer: 1 ms). So `src/components/drawers/emojiPictures.ts` has each row drawn once, in the device's own font, **by a worker** (`emojiWorker.ts`: the page never waits for it), and **keeps them on the device** (IndexedDB `skyreels_emoji_pictures`, until the browser or the screen's scale changes). On big screens it starts by itself a few seconds after the app; on phones when the drawer opens. A category changes from letters to pictures all at once; they look the same.
- **Emoji:** the same emoji drawer (`src/components/drawers/EmojiDrawer.tsx`, also comments and chats) holds every emoji of Unicode up to 15.1 (1,898, without skin tones, Unicode's own order and groups; since 2026-12-20, owner: many people, gestures, clocks, shoes… were missing; Unicode 16 is left out, many phones show it as empty boxes; rebuilt from the `unicode-emoji-json` list, the names and search words kept) with a fixed row of categories (`[data-emoji-categories]`) and **Recent** first (`skyreels_recent_emojis`, 18). Emoji use the device's font, except country flags (plus England, Scotland, Wales): those come from the app ("SkyReels Flags", Twemoji's flags, a COLR colour font, `public/fonts/twemoji-country-flags.woff2`), because Windows has none and Chrome drew the earlier Noto flags (an SVG colour font) empty — owner 2026-12-21, "no se ven las banderas" (`tests/fonts.spec.ts`). **Its frosted header** (and the GIF picker's; owner 2026-12-29, the glass was gone): the drawer itself is see-through since 2026-12-28, and a blur inside a see-through drawer paints only half over what it blurs, so the emojis were seen sharp. A solid strip behind them (`[data-glass-floor]`, as tall as the header and the name below it) makes the blur whole: any glass header inside a see-through drawer needs one.

## Posting (`createPost` in `src/services/atp.ts`)

"Post with #hashtag" (a hashtag's menu, owner 2026-12-25) opens the composer in text mode with the hashtag already written (`initialText`); nothing else in the composer changes.

Big screens only (owner 2026-12-26): a small button beside Cancel turns the composer into a column at the right and back (`docs/specs/desktop.md`, *Side mode*). Nothing else in it changes; on phones the button doesn't exist.

Links, @mentions and #tags become real links (`RichText.detectFacets`). A picture that can't be uploaded stops the post with an error in the composer. Bluesky takes pictures of up to 2 MB (the lexicon's `maxSize`): a bigger photo is shrunk to fit before upload (`src/utils/fitImage.ts`); a smaller one is not compressed again. **The photo's hidden data never goes out** (2026-12-27: where it was taken, camera, dates, a moving photo's video): Bluesky keeps the file as sent and anyone can download it. `src/utils/photoMetadata.ts` cuts it from JPEG, PNG and WebP files without touching the picture, its colours or which way up it goes; other kinds are redrawn as JPEG; GIFs stay as they are. A thread is posted in order, each post a reply to the one before; if one fails, the sent ones leave the composer and the rest stay. Options: `langs`, `labels`, `external` (GIF), `interaction` (first post only).

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`composer.spec.ts`**
- The emoji drawer has no gap under its header, whatever the size of the letters, and its glass has something solid behind the emojis

- Header keeps its height; grabber, Drafts next to Post; the text box fills the room
- 300 characters: the ring counts down and Post is blocked over it
- A thread: "+" under the picture, posted in order as replies, with the chosen languages
- Labels only with media, written as self-labels
- Cancel offers a draft; Drafts brings it back
- Emoji drawer: fixed categories that jump, and Recent first
- Emoji drawer: every emoji is drawn ahead of the scroll, and stays the right one after picking and searching
- Emoji drawer: the pictures are kept on the device, and drawn apart from the page
- Emoji drawer: the full list — people at work, gestures, clocks and the newer ones are there; search finds them
- Removing a picture does not crash; ALT text and crop on each picture
- Earlier posts of a thread can be edited again or deleted
- GIFs: picker with categories, posted as a GIF link; the GIFs start under the frosted header and pass behind it
- Who can interact: lists and quotes are written with the post
- The expanded composer ends just under the top pill
- With the keyboard open, the top and bottom bars stay in view; only the posts scroll
- A big photo is made to fit Bluesky's 2 MB; a small picture is sent as it is
- A small photo is posted without its hidden data (place, camera)
- The first screen: Cancel and Drafts on top, three ways to add media, Skip to composer bottom right
- Cancel on the first screen closes it; the next time it starts there again
- A video from the first screen lands in the composer with its length; over 3 minutes it turns red
- A picture taken on the first screen lands in the composer, without a length

<!-- behaviour-checklist:end -->
