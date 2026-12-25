# Big screens: tablets, notebooks, PCs

The same app with its pieces placed for a wide screen. Nothing is rebuilt: a post, a reply, a conversation, a profile's tiles are the phone's own components; only the frame around them changes. **The phone must look and weigh the same**: every rule here is behind `useDesktop()` or a `desk:` class.

**Code:** `src/utils/desktop.ts` (`useDesktop`, `useRoomy`, the post on screen), `src/hooks/useDesktopFrame.ts` (the frame: rooms left and right, panels, comments that follow), `src/hooks/useDesktopKeys.ts`, `src/components/desktop/` (`DesktopFrame` = `PostGlow` + `DesktopSidebar`, a file phones never download; `PostStage`; `layout.ts` with the sizes), `src/components/shared/SegmentTabs.tsx`. In `src/index.css`, the `desk:` variant.
**Design rounds:** `docs/history/design/desktop/` (round 4 is the approved base, with the owner's five corrections below).

## When

- At least **768 px wide and 560 px tall**. A phone on its side is too short: it keeps the phone layout. The condition is written twice, in `utils/desktop.ts` and in the `desk:` variant: change both together.
- **From 1100 px** the menu has its full room; narrower it keeps to its icons.
- **From 1000 px** the right panel sits beside the page; narrower (a tablet held upright) it opens over it.

## The owner's decisions (2026-12-25)

1. **The menu has two widths, chosen with the small arrow on its edge** (names or only icons), remembered on the device. **Folding it moves nothing else**: the page always keeps the full menu's room (232 px), and each icon stays in its exact place. Below 1100 px the room is the folded one (64 px); with names it opens over the page and folds again once something is chosen.
2. **What is inside looks like the phone.** The comments are no drawer here (no grip, no maximize, no dark background behind), but the replies, their levels and the reply bar are the same.
3. **The feed pill is always at the top, centred over the page.**
4. **New post is at the bottom of the menu, right above Settings.**
5. Kept from the mockups: next / previous beside the post at its top right; the author's photo, handle pill, words and time at the post's bottom (under it when it is wide); the profile's tabs on top with their names; Discover's tabs with a long search field always in sight; several panels at once in Messages; no dock.

## The frame

- 12 px around everything. Panels have 28 px corners and a thin `white/10` border. Behind it all, the post on screen as a soft light (`PostGlow`: its small picture, blurred); it keeps the last one on pages with no post.
- **Menu:** the account card (opens Accounts), Home, Notifications, then the side menu's groups, New post, Settings. The row of the page on screen is marked. Tapping the row of the page you are on does what the dock does on a phone (up, refresh, first tab). On a short screen (a notebook's browser) the rows are lower, so all of them fit without scrolling. With only icons, the name shows beside the icon under the mouse.
- **Right panel (400 px), one at a time:** comments or notifications. Opening it beside narrows the page; the video goes on playing.
- **Open comments follow the post on screen** (300 ms after it changes) and close when no post is on screen. They are one back step, whatever posts were seen meanwhile.
- Every other drawer (post menu, Share, Settings, Library, the composer…) is the phone's 448 px sheet, centred. The composer is untouched.
- Side swipes are off. The pages that aren't on screen are `inert`, so the Tab key can't slide to them. When the window changes size, the page on screen stays.

## A post

- `PostStage` puts the phone's post (`FeedItem`'s own box) in a rounded card: **9:16**, or **its own shape when it is wider than tall**, with its author and words under it. The buttons are outside, at its right, and above them the two arrows.
- **Mouse wheel: one notch, one post** (a trackpad's long push also counts as one). **Keys:** ↓ ↑ post, ← → photo of a carousel or post of a thread, space play / pause, M sound, Escape closes what is open.
- Over the card: ‹ › for a carousel or thread, and a video's sound button at the top right.

## Pages

- **Discover:** tabs with names + the search field; the mosaic has as many columns as fit; Feeds in columns; Trends, People and the results in a 680 px column.
- **Profile:** photo (124 px) at the left; name and handle, numbers and buttons, bio beside it; the tabs under them stay under the bar while scrolling; as many columns as fit. Tabs with lists: a 680 px column.
- **Messages:** the conversations (348 px at most) beside the chat. The open one is marked. Changing chat clears its messages and what was being written, so nothing goes to the wrong person. The right mouse button on a conversation shows the buttons a swipe shows on a phone.

## Behaviour checklist

`tests/desktop.spec.ts`:

- the menu is always in sight; no dock, no menu or bell buttons
- folding the menu moves nothing else, and is remembered
- on a short screen every row of the menu fits, none under New post
- the feed pill sits at the top, centred over the post
- next / previous, the wheel and the arrow keys change post; a wide photo keeps its shape
- a carousel moves with its arrows and the keyboard
- comments open beside the post, which goes on playing, and follow it to the next one
- comments close with the post they belong to; only one panel at the right
- the pages of the menu; a resized window stays on its page
- Discover: tabs with names and the search field always there
- profile: tabs with names on top, more columns; a post opened there goes back to it
- messages: the conversations beside the chat; changing chat leaves nothing of the last one
- a tablet held upright: only icons; with names the menu opens over the page and folds again
- a tablet on its side: the comments still open beside the post
- a phone, also on its side, keeps the phone layout
