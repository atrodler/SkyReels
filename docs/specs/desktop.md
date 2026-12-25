# Big screens: tablets, notebooks, PCs

The same app with its pieces placed for a wide screen. Nothing is rebuilt: a post, a reply, a conversation, a profile's tiles are the phone's own components; only the frame around them changes. **The phone must look and weigh the same**: every rule here is behind `useDesktop()` or a `desk:` class.

**Code:** `src/utils/desktop.ts` (`useDesktop`, `useRoomy`, the post on screen), `src/hooks/useDesktopFrame.ts` (the frame: rooms left and right, panels, comments that follow), `src/hooks/useDesktopKeys.ts`, `src/components/desktop/` (`DesktopFrame` = `PostGlow` + `DesktopSidebar`, a file phones never download; `PostStage`; `Columns.tsx` = the edges to drag and `SplitColumns`; `ProfileBanner`; `layout.ts` with the sizes), `src/components/shared/SegmentTabs.tsx`. In `src/index.css`, the `desk:` variant and the *Big screens* part at the end (`.desk-col`, `.desk-glass`, `.post-parts`, `.split`).
**Design rounds:** `docs/history/design/desktop/` (round 4 is the approved base, with the owner's five corrections below).

## When

- At least **768 px wide and 560 px tall**. A phone on its side is too short: it keeps the phone layout. The condition is written twice, in `utils/desktop.ts` and in the `desk:` variant: change both together.
- **From 1100 px** the menu has its full room; narrower it keeps to its icons.
- **From 1000 px** the right panel sits beside the page; narrower (a tablet held upright) it opens over it.

## The owner's decisions (2026-12-25)

1. **The menu has two widths, chosen with the small arrow on its edge** (names or only icons), remembered on the device. **The page takes the room it leaves**: the whole app is columns that are added, taken away or resized, and the change is animated (220 ms). (The first version kept the menu's room empty; the owner asked for this instead the same day.) Each menu icon stays in its exact place. Below 1100 px the room is always the folded one; with names the menu opens over the page and folds again once something is chosen.
2. **What is inside looks like the phone.** The comments are no drawer here (no grip, no maximize, no dark background behind), but the replies, their levels and the reply bar are the same.
3. **The feed pill is always at the top, centred over the page.**
4. **New post is at the bottom of the menu, right above Settings.**
5. Kept from the mockups: next / previous beside the post at its top right; the author's photo, handle pill, words and time at the post's bottom (under it when it is wide); the profile's tabs on top with their names; Discover's tabs with a long search field always in sight; several panels at once in Messages; no dock.

Second round, after trying it (2026-12-25):

6. **Light and quick.** No movement over ~240 ms, no slow blur: see *Keeping it light*.
7. **A photo is always whole**: the card takes the photo's own shape, also for each photo of a carousel or thread, so it never pans and has no full screen (nor the menu's Fill / Fit). Videos and text posts keep both.
8. **The arrows of a carousel or thread are outside the picture**, at its sides.
9. **Panels are see-through black**, never a flat colour. Explore has no glow at the top.
10. **The edge between two sections can be dragged** (a post and its comments, the conversations and the chat, a page and the Library), except the menu's. **Not between two parts of one page** (Trends, People): those columns are fixed.
11. **The Library is a column at the far right**, not a drawer.
12. **A full profile shows its cover behind the header**; Follow comes first, right of the numbers, then Message, Links, Share, all 40 px tall.
13. **Leaving a page leaves full screen**: before, Discover's tabs stayed hidden.
14. **From the profile card to the full profile** the card fades away (160 ms) while the profile fades in: never a phone-sized profile in between.
15. Trends and People use the whole width in two columns.

Third round (2026-12-25):

16. **A video has only the phone's sound button** (plus M).
17. **In a thread, a text post keeps the shape of the post seen before it**, so nothing resizes.
18. **A post with no feed pill over it** (opened from a profile, Discover, a quoted post) **takes the whole height**: `.post-tall`, 12 px above and under.
19. **Scrolling must be fluid everywhere**: no glass blur at all outside the composer, see *Keeping it light*.

## The frame

- 12 px around everything. Panels have 28 px corners and a thin `white/10` border. Behind it all, the post on screen as a soft light (`PostGlow`: its small picture, blurred); it keeps the last one on pages with no post.
- **Menu:** the account card (opens Accounts), Home, Notifications, then the side menu's groups, New post, Settings (its highlight is a rounded box: the menu's round corner is right under it). The row of the page on screen is marked. Tapping the row of the page you are on does what the dock does on a phone (up, refresh, first tab). On a short screen (a notebook's browser) the rows are lower, so all of them fit without scrolling. With only icons, the name shows beside the icon under the mouse.
- **Right column (400 px to start with), one at a time:** comments, notifications or the Library. Opening it narrows the page; the video goes on playing. None of them counts as an open drawer (`isAnyDrawerOpen`). A post opened from the Library leaves it open; another Library row of the menu changes its tab.
- **Edges to drag** (`ColumnHandle`, a small grip in the gap): right column 320 px to whatever leaves the page 440 px; Messages' conversations. `SplitColumns` without a `label` has fixed columns (Trends, People). A double click goes back to the first size, ← → move it with the keyboard. Kept on the device (`skyreels_width_<id>`), the right column's shared by its three panels.
- **Open comments follow the post on screen** (300 ms after it changes) and close when no post is on screen. They are one back step, whatever posts were seen meanwhile.
- Every other drawer (post menu, Share, Settings, the composer…) is the phone's 448 px sheet, centred. The composer is untouched: it also keeps its own timings and blurs (`data-phone-pace`).
- Side swipes are off. The pages that aren't on screen are `inert`, so the Tab key can't slide to them. When the window changes size, the page on screen stays.

## A post

- `PostStage` puts the phone's post (`FeedItem`'s own box) in a rounded card. **A photo: its own shape. A wide video: its shape. An upright video or a text post: 9:16** (in a thread, a text post keeps the last shape). The author and words stay over an upright picture (between 1:2 and 0.85) and go under any other; a carousel does the same for all its photos. Between two photos of different shape the card grows or shrinks (240 ms).
- The post's buttons are at its right, and above them the two arrows. A carousel or thread has ‹ › outside, in a lane of their own between the picture and the buttons. Where there is no room at both sides the card moves left.
- **Mouse wheel: one notch, one post** (a trackpad's long push also counts as one). **Keys:** ↓ ↑ post, ← → photo of a carousel or post of a thread, space play / pause, M sound, Escape closes what is open.
- Over the card: only the dots of a carousel or thread, and the phone's own controls.

## Pages

- **Discover:** tabs with names + the search field; the mosaic has as many columns as fit; Feeds in columns; Trends: topics left, network card right (it stays in sight). People: accounts left (in columns), starter packs right. Under 640 px both go one above the other. Search results in a 680 px column. The page is see-through black.
- **Profile:** photo (124 px) at the left; name and handle, bio, numbers and buttons beside it, over the cover, which fades out over the grid's first row (no cover: the phone's glow; hidden when blocked, gone, or labelled as something Bluesky would cover); the tabs under them stay under the bar while scrolling; as many columns as fit. Tabs with lists: a 680 px column.
- **Messages:** the conversations (348 px to start with) beside the chat. The open one is marked. Changing chat clears its messages and what was being written, so nothing goes to the wrong person. The right mouse button on a conversation shows the buttons a swipe shows on a phone.

## Keeping it light

- **The columns move with one CSS transition** (`.desk-col`); no React draw per frame. While an edge is dragged the sizes are written straight to the columns, and React knows only at the end.
- **A post's place is plain CSS** (`.post-parts`, container units): nothing is measured. Don't bring back a `ResizeObserver` there.
- **Pages not on screen are not laid out** (`content-visibility: hidden`, `RESTING_PAGE` in `App.tsx`).
- **The light behind** is painted once, blurred and darkened, on a 96 × 54 canvas that is stretched (`PostGlow`): no CSS filter.
- **Every list that scrolls is a layer of its own** (`will-change: scroll-position, transform` on `.overflow-y-auto`). On a computer's screen (density 1) the browser otherwise draws a list over a see-through page again at every step: this was the main cause of the slow scrolling.
- **No `backdrop-filter`** (except the composer and content warnings): what floats over photos is nearly solid black instead.
- **Tiles** (`.desk-tile`) aren't drawn far from the screen, and have no zoom, fade, blur or filter shadow; under the mouse, a thin light border. No loading pulse on them, and Discover's sections out of sight are hidden: hundreds of endless animations used to run on every page.
- **App draws on every new post; the pages don't**: what it gives them are stable functions (`useStableActions`). Don't pass them an inline arrow.
- Full screen's aura is only there once full screen was used.
- On big screens the usual 300 / 400 / 500 / 700 ms transitions are 180 / 240 ms (end of `src/index.css`), except in the composer.

## Behaviour checklist

`tests/desktop.spec.ts`:

- the menu is always in sight; no dock, no menu or bell buttons
- folding the menu gives its room to the page, and is remembered
- the edge between the page and the right column is dragged, kept, and a double click undoes it
- the Library is a column at the far right: the page goes on beside it
- a photo is always whole: no pan, no full screen
- leaving a page in full screen leaves full screen
- from the card to the full profile: never a phone-sized profile in between
- in a thread, a text post keeps the shape of the video before it; the video has one sound button
- the notifications panel scrolls and its rows open
- nothing goes on moving on a page out of sight
- Trends and People in two columns of the same page: no edge to drag
- on a short screen every row of the menu fits, none under New post
- the feed pill sits at the top, centred over the post
- next / previous, the wheel and the arrow keys change post; a wide photo keeps its shape
- a carousel moves with its arrows (outside the picture) and the keyboard
- comments open beside the post, which goes on playing, and follow it to the next one
- comments close with the post they belong to; only one panel at the right
- the pages of the menu; a resized window stays on its page
- Discover: tabs with names and the search field always there
- profile: tabs with names on top, more columns; a post opened there goes back to it
- messages: the conversations beside the chat; changing chat leaves nothing of the last one
- a tablet held upright: only icons; with names the menu opens over the page and folds again
- a tablet on its side: the comments still open beside the post
- a phone, also on its side, keeps the phone layout
