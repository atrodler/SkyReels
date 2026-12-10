# Post composer (dock "+")

`components/CreatePostModal.tsx`, opened from the dock's "+" (and "Quote" on a post). Goal (owner 2026-12-10): everything Bluesky's composer does, in SkyReels' own glass look. Mockups: `docs/design/composer/` — round 1 (`options-1.png`, all screens) and round 2 (`options-2.png`, the main screen after feedback). Built step by step; `tests/composer.spec.ts`.

## Main screen (round 2, built 2026-12-10)

- **Header** keeps its old height (`py-4`): Cancel · Drafts · Post. No expand button: a thin grabber line (36×4 px) sits in the header's top padding (`[data-composer-grabber]`). Dragging the header up = full height (90vh), down = smaller again, or close (asks about the draft when there is text). Tapping the grabber toggles the height. The sheet is 50vh (min 360 px) and grows to full height by itself when media is added.
- **"Drafts"** sits right next to "Post" (`[data-drafts-button]`). "Post" becomes "Post all" in a thread; it is disabled while any post is over 300 characters.
- **The text box takes all the free room** (it grows with the text; `flex-[1_0_auto]`, measured with flex off). With media or a quote under the text, the media sits right under the text and the free room below still focuses the text box when tapped.
- **Thread:** the line from your picture ends in a see-through "+" circle the size of the picture (40 px, `[data-add-thread]`, disabled while the post is empty). Earlier posts show dimmed, the line runs through all of them.
- **Tools line:** pictures/video (up to 4 pictures or 1 video, Bluesky's rule) · emoji · the post's language chip (`[data-language-button]`, first language + "+n") · a ring counting the **300 graphemes** per post (orange with the number at 20 left, red and negative over; the extra text is highlighted red). GIFs (Klipy) are not built yet: they need a Klipy API key.
- **Bottom line:** "Anyone can interact" (opens the old interaction settings, still not applied to the post — next step) · **"Labels"** on the right, only when the post has media (`[data-labels-button]`; orange with the chosen names once set).
- **Labels sheet** ("Add a content warning", `[data-composer-panel="labels"]`): one adult level (Suggestive `sexual` / Nudity `nudity` / Adult `porn`, tap again to clear) and/or Graphic media (`graphic-media`). Written as the post's self-labels (`createPost(..., { labels })`), only with media; removed when the media is removed.
- **Language sheet** (`[data-composer-panel="language"]`): up to 3, Recent on top (`skyreels_recent_post_langs`, remembered after posting), search. Starts with Settings → post language, else the device's language, else English. Sent as the post's `langs`.
- **Drafts** (`utils/drafts.ts`, IndexedDB `skyreels_drafts`, on this device — pictures and videos included): Cancel with something written asks "Save this post as a draft?" (Save draft · Discard · Keep editing, `[data-draft-confirm]`). The Drafts sheet lists them (thumbnail, text, date, kind; 🗑 deletes); tapping one loads it (the whole thread) and takes it out of the list; what was on screen is saved as a draft first, so nothing is lost.
- **Emoji:** the same emoji drawer (`components/EmojiDrawer.tsx`, also used by comments and chats), plus a fixed row of categories under the search (`[data-emoji-categories]`, tap = jump, the lit one follows the scroll) and a **Recent** section first (`skyreels_recent_emojis`, 18). The emoji themselves are the device's font: on Android phones that got Google's Noto 3D emoji they show in 3D (the font isn't published for the web yet).
- Back closes the sheets in order (`createPostLabels`, `createPostLanguage`, `createPostDrafts`, `createPostEmoji`, `createPostSettings`).

## Posting (`createPost` in `services/atp.ts`)

Links, @mentions and #tags become real links (`RichText.detectFacets`, when no facets are given). A picture that can't be uploaded stops the post with an error shown in the composer (it used to post without it). A thread is posted in order, each post a reply to the one before; if one fails, the unsent ones stay on screen.

## Still to build (round 1 screens the owner liked)

ALT text (+ALT on each picture, with Bluesky's note), crop editor, GIFs (Klipy, needs a key), "Who can interact" applied to the post (threadgate / postgate, lists, "use for my next posts").
