# Big screens: tablets, notebooks, PCs

The same app with its pieces placed for a wide screen. Nothing is rebuilt: a post, a reply, a conversation, a profile's tiles are the phone's own components; only the frame around them changes. **The phone must look and weigh the same**: every rule here is behind `useDesktop()` or a `desk:` class.

**Code:** `src/utils/desktop.ts` (`useDesktop`, `useRoomy`, the post on screen), `src/hooks/useDesktopFrame.ts` (the frame: rooms left and right, panels, comments that follow), `src/hooks/useDesktopKeys.ts`, `src/components/desktop/` (`DesktopFrame` = `PostGlow` + `DesktopSidebar`, a file phones never download; `PostStage`; `Columns.tsx` = the edges to drag and `SplitColumns`; `ProfileBanner`; `FullScreen`; `CameraCapture`; `layout.ts` with the sizes), `src/components/shared/SegmentTabs.tsx`. In `src/index.css`, the `desk:` variant and the *Big screens* part at the end (`.desk-col`, `.desk-glass`, `.post-parts`, `.split`).
**Without an account** it changes: [`signed-out.md`](signed-out.md).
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
5. Kept from the mockups: next / previous beside the post at its top right; the author's photo, handle pill, words and time at the post's bottom (always over the picture, see 20); the profile's tabs on top with their names; Discover's tabs with a long search field always in sight; several panels at once in Messages; no dock.

Second round, after trying it (2026-12-25):

6. **Light and quick.** No movement over ~240 ms, no slow blur: see *Keeping it light*.
7. **A photo is always whole**: the card takes the photo's own shape, also for each photo of a carousel or thread, so it never pans (nor has the menu's Fill / Fit). Full screen: see 24.
8. **The arrows of a carousel or thread are outside the picture**, at its sides.
9. **Panels are see-through black**, never a flat colour (a profile's is clearer since 2026-12-28, `profile-glass`; its cover is darkened only as much as the words need, 15 % a dark one to 58 % a white one, measured in `ProfileBanner`, and the name and description have a shadow). Explore has no glow at the top.
10. **The edge between two sections can be dragged** (a post and its comments, the conversations and the chat, a page and the Library), except the menu's. **Not between two parts of one page** (People): those columns are fixed.
11. **The Library is a column at the far right**; since 2026-12-26 it can also be a drawer (29).
12. **A full profile shows its cover behind the header**; Follow comes first, right of the numbers, then Message, Links, Share, all 40 px tall.
13. **Leaving a page leaves full screen**: before, Discover's tabs stayed hidden.
14. **From the profile card to the full profile** the card fades away (160 ms) while the profile fades in: never a phone-sized profile in between.
15. People uses the whole width in two columns; Trends its first topic across and the others in columns (2026-12-31).

Third round (2026-12-25):

16. **A video has only the phone's sound button** (plus M).
17. ~~In a thread, a text post keeps the shape of the post seen before it~~: replaced by 30.
18. **A post with no feed pill over it** (opened from a profile, Discover, a quoted post) **takes the whole height**: `.post-tall`, 12 px above and under, inside its frame (*The frame*).
19. **Scrolling must be fluid everywhere**: no glass blur at all outside the composer, see *Keeping it light*.

Fourth round (2026-12-25):

20. **The author, time, words and pill are always inside the picture**, also a wide one: nothing goes under it.
21. **Play and Mute of a paused video are at the card's very top** (12 px).
22. **The ‹ › of a carousel or thread never move the post's buttons**: › goes in the empty part of their column, between ⌃ ⌄ and the menu button.
23. **The light behind changes softly and only once a post stays**: see *Keeping it light*.
24. **Full screen is the whole screen with only the post in its frame, its light and its buttons** (owner 2026-12-27; before, only the picture on black): see *Full screen*.
25. **The profile card's photo wears a small arrow** (it opens the full profile; the card can't be slid up here).
26. **Feed details keeps its glass blur**; since 32 every drawer from the bottom does.
27. **In a full profile the whole handle pill and the name can be clicked**: the bar over them lets clicks through until it is glass.
28. **The composer's Take picture / Record video open the computer's camera** (`CameraCapture`).

Fourth round (owner 2026-12-26):

29. **Settings, the composer, My feeds and the Library can each be a drawer or a column at the right** ("sidebar mode"), with a small round button in their header (`SideModeButton`). The first three start as drawers, the Library as a column; the choice is kept on the device, one per drawer (`src/utils/sideMode.ts`). See *Side mode*.
30. **A text-only post is always a wide card** (16:10, up to 1080 px), also inside a thread, with words up to 1.5 times bigger than on a phone.
31. **No full-screen button on the post**: F, the ⋯ menu or holding the post.
32. **Every drawer from the bottom keeps its glass blur** (`rounded-t-[…]` + `backdrop-blur`): without it My feeds was see-through.
33. **A scrolled profile has a round button at its bottom right** that goes back to the top; since 2026-12-30 (owner) Explore, Feeds, Trends, People and the search results too (`components/desktop/BackToTop.tsx`). In a page under 900 px it goes above the pill at the bottom.
34. **Discover → Feeds: Featured / Popular** are titles in the open that the header says small once they are under it (owner 2026-12-31, the same on phones: `explore-feeds.md`; bands before).
35. **A post opened from the Library goes on through that same tab**, in its order (`src/utils/openedList.ts`): Saved and Likes with the filter chosen, reading more near the end; History from the entry opened, both ways, in the order it had then.
36. **Every thumbnail has a thin border** (profiles, Explore, Library), dark enough to only make it stand out (white 7 % since 2026-12-31, 13 % before). **Under the pointer** (owner 2026-12-31, `docs/design/explore-feeds/thumbnails-frame-hover.html`, "1" + "D"; before, a lighter line and a shadow inside on every edge): a shade rises from the bottom only, with what the post says (up to 3 lines, above the likes; `TileWords.tsx`), in every grid, Search's gallery too. Nothing to say, or a paper card that says it already: only the shade, and what the card has at its bottom turns white (owner 2026-12-31; before, only a lighter line). Behind a warning: only a lighter line (26 %). **Never while the tile is loading** (`data-tile-state`, `data-tile-late`), nor does its video start.

Fifth round (owner 2026-12-26):

37. **Shift + ? shows every keyboard shortcut**; see *Keyboard*.
38. **A photo or video opened from the comments** is as big as the window allows (a small picture, up to twice its size), and covers the columns and their edges. It and a reply's ⋯ menu are drawn on the window, not inside the comments' column (owner 2026-12-29: that column's edges, and the other column, stayed sharp over the blur). A new drawer opened from a column does the same (`createPortal`, or `useOnWindow`).
39. **Adding an account: the sign-in has the whole window** (`AddAccountScreen`), only an X; closing it goes back to the page it was opened from.
40. **My feeds has the Library's small round buttons**: edit and side mode at the left, X at the right; Cancel / Save only while editing. In the Library the side mode button is at the left too. The same on phones since 2026-12-30 (owner, option "A"; Manage / Done before).

Sixth round (owner 2026-12-27):

41. **A column at the right is closed only by another one** (or its own X / Escape): going to another page, or doing something in it, never does (`staysBeside` in `src/utils/sideMode.ts`). Also the comments: on a page with no post they stay with the last one's. Under 1000 px, where it lies over the page, it still closes.
42. **Settings has the other drawers' header**: side mode button (and, right after it, back) at the left, name in the middle, X at the right. As a column it stays open when an action opens something (Edit Profile…). The same on phones since 2026-12-30 (owner, option "A"; a white Done before), without the side mode button.
43. **The Library's tabs are always centred** (equal sides, whatever buttons they have).
44. **A video takes its own shape too, whole** (4:5, square, wide…); the ⋯ menu has no Fill / Fit here. With no shape declared, its first picture tells it before the post is reached.
45. **A wide post is in the middle of the page**, a tall one starts right under the feed pill; and it uses the width: at its left only the room of the ‹ of a carousel or thread (46 px). (For a few hours every post started under the pill: on a wide one it looked forced.)
46. **The box changes shape together with the slide** of a thread or carousel, not after it (`STAGE_MOVE_MS`, 340 ms).
47. **Full screen and a resized window keep the post**: `useSwipePager` puts the feed back on it before it is painted.
48. **Discover's header** is frosted glass (Trends and Feeds had bands stuck under it until 2026-12-31) (owner 2026-12-28; solid before: "muy oscuro"): a 15 % tint and a 20 px blur, so nothing under them can be read. Search's results are see-through too. **The headers are the phone's** (owner 2026-12-30: "replicar en desktop los estilos de headers y sus transparencias"): a scrolled profile, the conversations once scrolled (with the blue glow behind the inboxes before) and an open chat have the 40 % glass (`data-bar-glass`) ending in a straight lit edge (`data-bar-edge`; the profile's had 24 px round corners before); Explore has no strip at its top, the same edge once scrolled. Their buttons and pills are 60 % black (`data-bar-controls`), not the nearly solid black of what floats over photos. No glow of Explore's colours (not asked for). **The search gallery** has as many columns as fit.

49. **A grid with empty room under it asks for more by itself** (search, Explore, Feeds; `useFillPage`): on a wide window a whole page of results fits, with nothing to scroll. Each page is asked for once; a failed one waits for a scroll.
50. **The emoji drawer is light**: rows out of sight not drawn, two categories first and the rest right after it opens (`EmojiGrid`, `[data-emoji-drawer]` in `src/index.css`). Its look on phones is untouched.
51. **What a shortcut opens is gone through with the keyboard**, and the page behind waits until it is closed (*Keyboard*). L shows the heart; + / - are "Show more / less like this", with their faces over the post.
52. **Escape goes back in the page before it closes the column beside it** (`src/utils/escapeOrder.ts`, `useEscapeKey`): what is over the page (full screen, a card, a drawer), then what the page went into — a post, someone's profile, a post opened in Explore or Search: what has a back button at the top left —, then the column. Only when the column is the one being used (the last click was in it, or something is being written in it) it goes first; a shortcut about the post gives the turn back to the page. A post or profile closed this way returns to where it was opened from (`closePageStep`).
53. **A drawer in the middle stays in the middle** (owner 2026-12-31: feed details went down and came back when a rule was opened): when what it holds gets taller or shorter — another view, a list that arrives, Show details — it grows or shrinks from its middle in 260 ms (`src/hooks/useSheetResize.ts`, in every drawer through `useSheetDrag`; not the composer's). Nothing comes in from the bottom of the window: `animate-slide-up` only fades in here.
54. **Discover's sections slide side by side**: the one being left is drawn until it has gone, and a far one comes in as if it were the next (before, the ones between went by as a black gap).

## The frame

- **A post opened from somewhere** (Explore, Search, a profile, a quote; owner 2026-12-30, option "B"): all have the same frame, a panel's place and shape (12 px around, 28 px corners), the back button 12 px inside it. Its light (`PostGlow frame`) is the same picture's but stronger (55 % instead of 30 %, plus 5 % white and a lit edge): with the same light as behind the app only its line was seen. It starts from the light behind, so it is never black. In full screen there is no frame. Home has none: there is nothing to go back to. Rejected: the panels' dark glass (A), the outside darkened (C).
- 12 px around everything. Panels have 28 px corners and a thin `white/10` border. Behind it all, the post on screen as a soft light (`PostGlow`: its small picture, blurred); it keeps the last one on pages with no post. **It is never left half way** (owner 2026-12-31, "se ponen en negro de manera aleatoria"): leaving Home before it was painted gave it up for good, and every page stayed black; now it goes on, and if no post has been on screen yet it takes the feed's first picture (`firstLight`).
- **Menu:** the account card (opens Accounts), Home, Notifications, then the side menu's groups, New post, Settings (its highlight is a rounded box: the menu's round corner is right under it). The row of the page on screen is marked. Tapping the row of the page you are on does what the dock does on a phone (up, refresh, first tab). On a short screen (a notebook's browser) the rows are lower, so all of them fit without scrolling. With only icons, the name shows beside the icon under the mouse.
- **Right column (400 px to start with), one at a time (two from 1700 px, or from 1252 px beside a pinned one):** comments, notifications, a drawer in side mode (the Library, Settings, the composer, My feeds), or a page (*Pages as columns*). Opening it narrows the page; the video goes on playing. None of them counts as an open drawer (`isAnyDrawerOpen`). A post opened from the Library leaves it open; another Library row of the menu changes its tab.
- **Edges to drag** (`ColumnHandle`, a small grip in the gap): right column 350 px (the composer's rows need it) to whatever leaves the page 440 px; Messages' conversations. `SplitColumns` without a `label` has fixed columns (People). A double click goes back to the first size, ← → move it with the keyboard. Kept on the device (`skyreels_width_<id>`), the right column's shared by its three panels.
- **Open comments follow the post on screen** (300 ms after it changes); on a page with no post they stay with the last one's (41). They are one back step, whatever posts were seen meanwhile.
- **Drawers** (owner 2026-12-27): every one that isn't a column (post menu, Share, the profile card, starter packs, the composer, Settings, emojis, GIFs, My feeds…) is the phone's 448 px sheet **in the exact middle of the window**, round on its four corners (28 px) and **without the line at its top**; it can't be dragged closed with a finger. It appears there (closer and clearer) instead of coming from below. A new drawer needs three classes: `sheet-place` on its outer box, `sheet` on the sheet, `sheet-grip` on the line (rules in `src/index.css`, only for big screens). A drawer opened from the composer or the comments (emojis, GIFs, ALT…) is drawn on the whole window too, also when these are a column, and Escape closes only it (`components/shared/onWindow.ts`).
- **What a drawer in the middle looks like** (owner 2026-12-28): **everything behind it is blurred** (its veil: black 60 %, 20 px blur, over the whole window, the menu and columns too; the composer's veil keeps its lighter dark) and **every sheet has the same background, feed details'**: `rgb(10 10 10 / 0.7)`, border `white/10`, one shadow. All in `src/index.css`: the sheet itself doesn't blur (the veil already did), so there is one blur per drawer. Not the composer. Solid pieces inside a sheet are not wanted.
- **The same room above and below** (owner 2026-12-28): a drawer as tall as what it holds leaves the same space over its first thing and under its last one (`desk:pb-…` in each; a phone keeps its bigger bottom, for the finger and the safe area). My feeds is only as tall as its list. Checked for each in `sheets.spec.ts` (`FITS`).
- **The emoji drawer** has its glass header and names again (solid from 2026-12-26 to 2026-12-28); the names stick right under the header. Its sheet must not become a group of its own (`will-change: opacity`, a filter): the sharp emojis would show through the glass.
- **Settings**: 940 px wide, the categories at the left and what they hold at the right (owner 2026-12-31, `settings.md`; the 448 px sheet before); what scrolls is a round box (18 px) with 12 px around it, also as a column.
- **The menu's group names** (Personal, Discover, Library): a line at each side, the right one up to the same margin as the left one, both at the middle of the word.
- The composer: only its place and that line changed (the owner asked for both); its size is the phone's small one (the line was also the button that made it taller: for that, the column). It keeps its own timings and blurs (`data-phone-pace`).
- Side swipes are off. The pages that aren't on screen are `inert`, so the Tab key can't slide to them. When the window changes size, the page on screen stays.

## A post

- `PostStage` puts the phone's post (`FeedItem`'s own box) in a rounded card. **A photo or video: its own shape. A text post: 16:10.** The card never gets thinner than 0.45 nor wider than 2.6: a longer picture is whole with black beside it. The author and words are always over the picture, on a darker bottom of at least 210 px; opened words scroll inside the card (`data-post-words`). Between two photos or thread posts of different shape the card grows or shrinks while the next one slides in (340 ms): `slide.to` in `useThreadSwipe` gives it the next shape at once, and a text post's words are laid out at their final size (`TextBox`, `.post-text`), so they are only uncovered.
- The post's buttons are at its right, and above them the two arrows. A carousel or thread has ‹ › outside, › in that same column (`--arrow-y`); the buttons are in the same place with or without them. Where there is no room at both sides the card moves left.
- **Mouse wheel: one notch, one post** (a trackpad's long push also counts as one). **Keys:** ↓ ↑ post, ← → photo of a carousel or post of a thread, space play / pause, M sound, F full screen, Escape closes what is open.
- Over the card: only the dots of a carousel or thread, and the phone's own controls, and a full screen button that shows under the mouse.

- **Its round corners** (owner 2026-12-28): the card sits on whole pixels (`round()` in `.post-card`) and has one black background, 1 px smaller than itself (`.post-card::before`); FeedItem's own black layers are clear on big screens. As big as the card, each left a dark edge around the corners; between two pixels, the thin border was drawn broken.

## Side mode

- The drawer is the same component; only its place changes. Its outer box gets `data-side-panel` and its sheet `data-side-sheet`; the CSS at the end of `src/index.css` puts it in the column, and hides its background (`data-sheet-backdrop`) and grip (`data-sheet-grip`). The Library has its own classes for it.
- In side mode it doesn't count in `isAnyDrawerOpen`, doesn't pause the post, and can't be dragged closed. `useDesktopFrame` keeps one column at a time: the one just opened closes the others. The composer closed that way keeps what was written.
- **The composer:** only where it is placed changes, plus the button beside Cancel (the owner wants nothing else of it touched). Its own sheets open in the middle of the window (*Drawers* above; inside the column until 2026-12-27).
- **My feeds** stays open when a feed is chosen; pins and order are stored on Save of its Manage mode, or when it closes.
- Going to another page leaves the columns open (41).

## Keyboard

- The one list is `src/components/desktop/shortcuts.ts`: `useDesktopKeys` obeys it and `ShortcutsDialog` shows it. A new shortcut is a row there, plus what it does in `App.tsx` (a row of the menu needs nothing: its id is enough).
- Single keys for the post and for what opens; **G and then a letter** (1.5 s to press it) for places and the Library.
- They do nothing while writing, with a drawer or dialog open on top, or with Ctrl / Alt / Cmd. A drawer in side mode doesn't stop them.
- **Inside a menu, prompt or drawer open over the page** (`src/hooks/usePromptKeys.ts`): the arrows go from one choice to the nearest one that way (right / left stay in the row), Enter or Space chooses, Escape closes it. Opened with a key, its first choice is already lit; what Enter opens from there (Report, "Delete this post?"…) too. The post, carousel and thread don't move until it is closed, with Escape or the mouse. Not in the composer, nor in drawers in side mode (the page goes on beside them). A new drawer needs `role="dialog"` for this.
- **+ / -** (Show more / less like this): the post menu's rule and faces (`FeedbackFace.tsx`); where the feed doesn't listen, a notice says so. After - the post leaves the feed. **L** shows the heart when it likes, not when it takes the like back.
- Repost or Quote opened with R: Escape or R closes it.

## Button names

- **A button that is only an icon says its name under the mouse, with its key** (owner 2027-01-02, "A": the dark pill; `docs/history/design/names-notices/names-AB.jpg`). `src/components/desktop/ButtonNames.tsx`, one for the whole window: it reads the button's `aria-label` (or `title`), so a new icon button only needs that. The post's keys and the menu's come from `shortcuts.ts`.
- After 350 ms, at once when going from one button to the next; a click, a key or scrolling puts it away. At the left of the post's buttons, at the right of the folded menu, under the others. The browser's own `title` is taken off meanwhile.
- Not in the composer, on buttons with words or photos, on touch, nor on phones.

## Full screen

- **In:** F, the post menu, or holding the mouse on the post (it stays, no need to hold 3 s). **Out:** Escape, F, or a click on a photo; a click on a video plays / pauses. The X at the top right is only for touch screens.
- The browser's own full screen is asked for; where it isn't given, the app's whole window is used. Leaving one leaves the other.
- Only the post in its frame, its light behind, and at its right all its buttons with ⌃ ⌄ (owner 2026-12-27). No author, social pill, words, bottom shade, menu, column or feed pill; the post takes the height they leave. What moves inside the post stays: the ‹ › and dots of a carousel or thread, a video's time bar, Play and Mute while paused; with the mouse still for 2 s these and the pointer hide too (`data-idle`), the buttons don't.
- The buttons work there: like, repost, share and the menu open over it. What opens in the column at the right (comments, a quote) leaves full screen, or it would open hidden.
- It is CSS: `[data-full]` on App's root hides the rest. The panel at the right is only hidden: it is there again on leaving. The phone's full screen (a box with a coloured light) isn't used here.

## The camera

`CameraCapture`, downloaded when first opened. Big screens: the first screen's Take picture / Record video and the composer's camera button. Phones: the composer's camera button only (owner 2027-01-01; the first screen still opens the phone's own camera app, which can't change between photo and video on Android), back camera first, a button for the other side; on a page without https, where the browser gives no camera, the phone's own. **PHOTO / VIDEO** change in place; the microphone is asked only for Video and the picture doesn't restart. Live picture (as in a mirror; what is kept isn't turned), the camera's list when there are several (the chosen one is remembered on the device), a video with sound up to 3 minutes (mp4 where the browser can, else webm), then *Use picture* / *Use video* or *Retake*. The camera is off as soon as something is shot or it is closed. No camera, not allowed, used by another app or a page without https: it says so. Escape closes only the camera.

**Look** (owner 2027-01-01, "A5"; `docs/design/composer/camera-a-variants.png`, the rest as `camera-flow.png`, `camera-desktop.png`; the other ways to change, `camera-switch.png`, were not chosen):
- PHOTO / VIDEO in capitals in a glass pill on the picture's lower edge, the lighter part slides to the chosen one; a sideways swipe on the picture changes it too. The shutter alone under it, 84 px, always in the middle: white for a photo, red for a video.
- Phones: the picture from the top edge, across the whole width, 9:16, whole (`object-contain`: all that is kept is seen; a short phone has black at its sides); the buttons under it, never on it but the pill and the X. No title.
- Recording: only the time (red, at the top) and the stop button; its ring fills up to the 3 minutes.
- Looking at it: *Retake* and *Use…* where the shutter was; a video plays by itself, over and over, with a play button and a bar of the app's own (`VideoShot`; a recording doesn't say how long it is, so it is timed while it records).
- Big screens: a 16:9 window up to 1200 px, everything on the picture, the list of cameras at its top right.

## Pages

- **Discover:** tabs with names + the search field; the mosaic has as many columns as fit; Feeds in columns; Trends: the first topic across, the others in as many columns as fit. People: accounts left (in columns), starter packs right. Under 640 px they go one above the other. Search results in a 680 px column. The page is see-through black.
- **Profile:** photo (124 px) at the left; name and handle, numbers and buttons, and under them the description (owner 2026-12-27) beside it, over the cover, which fades out over the grid's first row (no cover: the phone's glow; hidden when blocked, gone, or labelled as something Bluesky would cover); the tabs, icon and name each, in a pill at the bottom, in the middle, over the grid (owner 2026-12-30: where a phone and a column have them; under the header before); as many columns as fit. Tabs with lists: a 680 px column.
- **Messages:** the conversations (348 px to start with) beside the chat. The open one is marked. Changing chat clears its messages and what was being written, so nothing goes to the wrong person. The right mouse button on a conversation shows the buttons a swipe shows on a phone.

## Keeping it light

- **The columns move with one CSS transition** (`.desk-col`); no React draw per frame. While an edge is dragged the sizes are written straight to the columns, and React knows only at the end.
- **A post's place is plain CSS** (`.post-parts`, container units): nothing is measured. Don't bring back a `ResizeObserver` there.
- **Pages not on screen are not laid out** (`content-visibility: hidden`, `RESTING_PAGE` in `App.tsx`); on phones too since 2026-12-28, see *Pages that aren't on screen* in `navigation.md`.
- **The light behind** (`PostGlow`) is one 96 × 54 canvas, stretched. A new post's picture is decoded away from the page's own thread once the post has stayed 180 ms, made tiny and big again (that is the blur), and mixed into the last light in 900 ms, 25 small steps a second: no layers added, no CSS filter, no React draw. A light counts as shown only once it is fully painted (2026-12-28: a post leaving the screen for an instant left it black for good; that also made the desktop screenshots fail at random).
- **Every list that scrolls is a layer of its own** (`will-change: scroll-position, transform` on `.overflow-y-auto`). On a computer's screen (density 1) the browser otherwise draws a list over a see-through page again at every step: this was the main cause of the slow scrolling.
- **No `backdrop-filter`** (except the composer, content warnings, the drawers from the bottom while they are open, and strips of ~50 px where something scrolls under: Discover's header and bands since 2026-12-28, a scrolled profile's bar, the conversations' and a chat's header since 2026-12-30): what floats over photos is nearly solid black instead.
- **Tiles** (`.desk-tile`) aren't drawn far from the screen, and once loaded have no zoom, fade, blur or filter shadow; a thin dark border always; under the mouse, point 36. While they load, a wave and a blur (owner 2026-12-31, `explore-feeds.md`, *How thumbnails load*), only on screen and only until they are in; and Discover's sections out of sight are hidden: hundreds of endless animations used to run on every page.
- **App draws on every new post; the pages don't**: what it gives them are stable functions (`useStableActions`). Don't pass them an inline arrow.
- On big screens the usual 300 / 400 / 500 / 700 ms transitions are 180 / 240 ms (end of `src/index.css`), except in the composer.

## Round of the ten ideas (owner 2026-12-27)

Mockups: `docs/history/design/desktop-ideas/`. **Rejected:** idea 1 (menus beside their button) and idea 2 (the profile card on hover): a drawer darkens the screen, blocks what is behind and opens in a predictable place. Don't propose them again.

- **A video's volume** (`components/desktop/VolumeButton.tsx`, `utils/volume.ts`): only on a paused video, on the Mute button that was already there. Under the pointer it grows downwards into a standing bar; at the bottom it mutes. Kept on this device (`skyreels_volume`); a phone's button is as it was.
- **The time bar's picture** (`components/desktop/TimePreview.tsx`): under the pointer, or while dragging, the picture of that moment with its time. A second silent player of the same video in its smallest quality, made the first time the pointer is on the bar and gone with the post.
- **Looking closely at a photo** (`components/desktop/PhotoZoom.tsx`, `utils/photoZoom.ts`): the magnifier at the photo's top right (shown under the pointer), `Z`, or Ctrl + wheel / two fingers over it. A double click still likes. Whole window: the wheel goes closer to the pointer, dragging moves it, a click goes in and out, − / % / + / Fit, and a small copy with the part on screen. Escape, `Z`, X, back or a click beside the photo leave. Automatic advance waits. What only big screens use (`desktopPart` in `src/utils/lazyOnOpen.tsx`: this, full screen, Go anywhere, the small video…) is downloaded ahead once the app is idle, so a click never waits for the network (owner 2027-01-01: the first click with the connection lost left the page black). A photo that can't be loaded says so.
- **On a small screen, the page and one column** (owner 2026-12-29: "no mostrar más de 2 columnas a la vez, a no ser que una de ellas está fijada"): from 1252 to 1699 px another column takes the place of the open one, unless that one is pinned: then the second fits beside it as below. Unpinning it leaves the last used one. From 1700 px two always fit (`useTwoAlways`).
- **Two columns at once** (from 1252 px since 2026-12-28, 1700 before: with one pinned, the second lay over the post. Owner: "achicar el contenido del feed". The page shrinks down to 440 px, the columns from 400 down to 350; under 1420 px the menu keeps to its icons while there are two. `useTwoColumns`; places in `utils/columnSlots.ts`, sizes in `hooks/useDesktopFrame.ts`): any two of comments, Notifications, Library, Settings, My feeds and the composer as columns. The comments always go beside the post; a third takes the place of the least used one (*Pages as columns*); each has its own edge to drag and its kept width. A window that gets narrower keeps the last used one. Escape closes the one being used, else the last one opened. The panel's id is in `data-side-panel` (`--w-<id>`, `--shift-<id>` in `index.css`).
- **The small window** (`components/desktop/MiniPlayer.tsx`, `hooks/useMiniVideo.ts`): the video that was playing goes on, from where it was, when another page is chosen. Not one paused by hand, nor when the new page brings a post. Bottom right (over the writing bar on Messages); dragged to any corner, remembered (`skyreels_mini_corner`). A click goes back to the video, further on by then. Its own pause, with full symbols (two solid bars, a solid triangle; outlines looked wrong, owner 2026-12-31); the app's sound and volume; it waits while something darkens the page. Any post on screen ends it.
- **The live grid** (`components/desktop/LiveTile.tsx`, `TileMenu.tsx`; profile, Explore, search and Library): a tile's video plays silent under the mouse after a moment, with the time left and a thin line. Never behind a content warning. Right button: Open in a new tab, Like, Save, Share, Copy link, Save photo, More (the post menu **without its playback controls**: the same drawer, `withoutPlayback`), with the same keys as a post. It opens from the pointer and closes with a short animation; while it is open **nothing else takes the mouse**: a click anywhere outside, with either button, only closes it (`data-tile-menu-behind`; owner 2026-12-31). Ctrl + click and the wheel's button open a new tab. A new grid puts `<LiveTile post>` right after its picture, inside its `.desk-tile`.
- **Ctrl + K** (`components/desktop/GoAnywhere.tsx`): my feeds, people, the app's places with their keys, a pasted bsky.app link, and the search at the end. As tall as what it finds, up to 680 px (less if it doesn't fit), where it scrolls (owner 2027-01-02; for a few hours it was always 680). That tallest box would be in the middle of the window; a shorter one keeps its top, so the field never moves while writing. The change of height is animated. Also while writing; not over a drawer that darkens the page.
- **Dropping or pasting a photo or a video** (`components/desktop/DropArea.tsx`): only over the composer or the comments, "donde realmente se puedan añadir". It goes through the same function as their picture button; nothing in the composer's look changed (the dashed "Drop it here" shows only while dragging). Anywhere else a dropped file does nothing, and the browser doesn't leave the app for it.
- **The browser** (`hooks/useAddress.ts`, `utils/address.ts`, `components/desktop/BrowserTab.tsx`): every place has its address (`navigation.md`, *Addresses*); the tab says `(n) Name · SkyReels` and its icon has a red dot while something is unread (`favicon-unread.svg`).
- **System notices** (`services/systemNotices.ts`): off until Settings → Notifications → System Notices is turned on (big screens only), when the browser asks for permission. Only while the app is open and isn't being looked at: a new notification or message, once each; more than three together are told as a number. A click opens it. With the app closed there are none (that needs a server of our own).
- **Turning the installed app** (`src/index.tsx`): a tablet (shortest side of 600 px or more) gets `manifest-tablet.webmanifest`, equal but for `orientation: any`; phones stay upright (owner: "ahí solo vertical está bien"). Change both files together. One already installed may need installing again.

## Pages as columns (owner 2026-12-27)

The owner: "cualquier elemento (excepto menú principal y posts)" can be a column at the right; mockups in `docs/history/design/sidebars/`, **option B with the pin**. **Only on big screens**: phones are untouched. The code: `hooks/usePageColumns.ts` (where each page is), `components/app/PagePlace.tsx` (its box), `utils/columnSlots.ts` (who gets which place).

- **Which:** the profile (mine or anyone's), Messages with its chats, and Discover with Search (one page, so one column). Never the menu nor a post.
- **A page is in one place at a time**, never repeated. In a column it is the phone's screen, but **as see-through as the other columns** (owner 2026-12-27: `column-glass` on its box; its own layers, solid on a phone, carry `column-clear`; the phone's dark cloud under a profile's header is `col:hidden` since 2026-12-28; a profile's glass is clearer than the rest, page and column: .34 instead of .58, option "B" of `docs/history/design/profile-glass/`, because its photos cover most of it), and **the profile has its cover** behind its header, 260 px and fading out (`ProfileBanner`; without a cover, the phone's glow). Feeds' bands are the page's: from edge to edge and against the header (`col:` classes, for what a page changes only as a column).
- **To the side:** its button on the page ("Open at the side"), or the small one that shows with the mouse on its row of the menu. The page goes back to what it showed before, or Home. **Back to the page:** the button at the column's top left, or the same one of its row.
- **It opens where it was last used** (`skyreels_side_…`, `utils/sideMode.ts`). A click on the row of an open column closes it; another row of Discover changes its tab.
- **Inside a column:** a post opens on the page, and the column stays as it was; a profile opens in the same column, with ‹ while there is one to go back to. Changing page never closes a column.
- **When there is no place left:** the least recently used one goes. **The pin** is the grip of the column's left edge (owner 2026-12-28, option "B" of `docs/history/design/column-pin/`): the plain grip turns into it under the pointer (always in sight on a touch screen), white when on; a click pins, a drag from it resizes. It keeps one from ever going by itself; it goes with its column. One with something written and not sent is the last to go. With all pinned, a page opens as a page, and comments, Notifications or a drawer lie over the page beside the columns until they are closed.
- **A smaller window** puts the least used away (pinned or not) and brings it back with the room. Under 1000 px nothing fits beside the page: all are pages again, and it is remembered.
- **Escape and back:** first what is over the page, then a step inside the column (chat, previous profile, search), then the column.
- How it works: the page is not made twice nor moved in the DOM: its wrapper is `display: contents` as a page and `position: fixed` (`[data-page-column]`) as a column, so what was being read or written stays. Inside, `useDesktop()` is false and the `desk:` classes don't apply (its variant in `src/index.css` excludes `[data-page-column] *`); use `useBigScreen()` for what must know the real screen. A post opened from it is drawn on the page's place (`OnPage`).

## Behaviour checklist

`tests/desktop.spec.ts`:

- the menu is always in sight; no dock, no menu or bell buttons
- folding the menu gives its room to the page, and is remembered
- the edge between the page and the right column is dragged, kept, and a double click undoes it
- the Library is a column at the far right: the page goes on beside it
- a photo is always whole: no pan; holding it opens it in full screen, a click closes it
- full screen: the post in its frame, its light and its buttons, nothing else; Escape leaves
- full screen: the buttons work there; the comments leave it
- the buttons at the side stay put with or without the arrows of a carousel; Play and Mute at the top of a paused video
- a post opened from the Library after seeing another profile far down
- the profile card says its photo opens the full profile, where the whole name row opens the identity
- the composer takes a picture and records a video with the computer's camera
- feed details keeps its glass: what is behind does not show through
- leaving a page in full screen leaves full screen
- from the card to the full profile: never a phone-sized profile in between
- a text post is always a wide card, also in a thread; the video has one sound button
- Settings / the composer / My feeds: a drawer that a small button turns into a column, remembered
- the composer as a column keeps what is written; its own sheets open in the middle of the window
- the Library as a drawer: a post opened from it closes it
- a post opened from the Library goes on through that tab, in its order, reading more as it nears the end
- a post opened from the History goes on to the one seen before it
- a scrolled profile has a button back to its top
- Explore, Feeds, Trends, People and the search results have the button back to the top; in a narrow page it does not cover the pill
- a username pill stands out the same: glass over a post, a cover and in comments, a bit lighter than a dark page
- Discover → Feeds: the titles go up with the page and the header says small which part is on screen, with no arrows
- My feeds keeps its glass; every thumbnail has its border, and what the post says comes up under the pointer
- Shift + ? lists the shortcuts; the keys open what they say, not while writing
- adding an account: the sign-in has the whole window, only an X; it goes back to where it was
- a photo opened from the comments is as big as the window allows; it and a reply's menu cover the columns and their edges
- My feeds has small round buttons: edit and side mode at the left, close at the right
- full screen and a resized window stay on the same post
- a video has its own shape, whole; a wide one in the middle of the page, using its width
- in a thread the box changes shape together with the slide, and the words keep their size
- Settings: side button at the left, name in the middle, X at the right; as a column it stays after an action
- the Library keeps its tabs in the middle, whichever is chosen
- Discover: the topics of Trends go under the frosted glass header while scrolling
- Search is as see-through as Explore, and what is behind it is hidden
- a profile that scrolls: its bar is the phone's frosted glass, with a straight lit edge
- Explore has no header strip at its top, and the phone's glass with its lit edge once scrolled
- Search: the posts as a gallery use the whole width
- Escape goes back in the page first, then closes the column beside it; the column being used goes first
- L shows the heart; + and - show their faces over the post and reach the feed
- what a key opens is gone through with the arrows; the feed waits until it is closed
- Search: the gallery asks for more posts while there is empty room under it, each page once
- the emoji drawer of the composer as a column is round and fills by itself
- the notifications panel scrolls and its rows open
- nothing goes on moving on a page out of sight
- Trends uses the whole width, its topics in columns; People in two columns of the same page: no edge to drag
- on a short screen every row of the menu fits, none under New post
- the feed pill sits at the top, centred over the post
- next / previous, the wheel and the arrow keys change post; a wide photo keeps its shape
- a carousel moves with its arrows (outside the picture) and the keyboard
- comments open beside the post, which goes on playing, and follow it to the next one
- a column stays open on every page, also its own post gone; only another column closes it
- the pages of the menu; a resized window stays on its page
- Discover: tabs with names and the search field always there
- profile: tabs with names at the bottom, in the middle, more columns; a post opened there goes back to it
- a post opened from Explore, a profile or a quote has one frame, lighter than what is behind the app
- messages: the conversations beside the chat; changing chat leaves nothing of the last one; the phone's headers: the conversations go under theirs
- a tablet held upright: only icons; with names the menu opens over the page and folds again
- a tablet on its side: the comments still open beside the post
- a phone, also on its side, keeps the phone layout

`tests/desktopmedia.spec.ts`:

- a paused video: the volume stands under the Mute button, and is kept
- the time bar shows the picture of the moment under the pointer
- a photo looked at closely: button, Z, wheel, dragging, and out again
- the video goes on in a small window on another page; a click goes back to it, further on
- no small window after a video paused by hand, nor when another post opens; its X ends it
- a tile's video plays under the mouse, and only there
- the right button on a tile: the post's actions, without opening it
- a text post's tile has the shade under the mouse too, without its words again
- while a tile's menu is open, a click elsewhere only closes it
- More in a tile's menu: the post's menu without the playback controls
- Search's gallery has the tile's menu
- a tile still loading shows no shade nor words under the mouse; they come once it is there

`tests/desktopbrowser.spec.ts`:

- two columns at once: the comments beside the post; a third takes the least used one's place
- each of two columns has its own edge to drag, and is kept
- a profile and a post have their own address and tab title; back returns to the plain one
- an address opens what it says: a post at the start, a profile written in the bar
- a phone opens a post by its address too, and shows it, with a plain title
- a tablet installs the app that turns; a phone the upright one
- system notices: off until its switch; then what arrives while the app is behind, once
- Ctrl + K goes anywhere by writing: a section, a person, the search, a pasted link; it is as tall as what it finds, and its field never moves
- photos are dropped or pasted where they can be added: the composer and the comments, nowhere else

`tests/sidebars.spec.ts`:

- a page becomes a column with its own button, and goes back to the page; the menu remembers where it was
- Messages from its row in the menu: the chat has its back button, and what is being written stays when it moves
- a post opened from a column goes on the page, and the column stays as it was
- someone else's profile opens in the same column, with a way back; Escape goes back too, then closes it
- a third column takes the place of the one unused the longest
- a column with unsent words is the last to go
- a pinned column never goes by itself; with both pinned, a third page opens on the page and a panel over it
- two columns shrink the page and never lie over it, 1920 / 1440 / 1280 px wide
- the pin is the grip: seen under the pointer, a click pins, a drag from it only resizes
- a smaller window puts one away, which comes back with the room; with no room beside the page, it is a page
- a small screen has the page and one column; one more only beside a pinned one, and it goes when that one is unpinned
- Discover and Search share a column: another row changes its tab, Search writes in it
- Escape and back close what is open over a column first, then the chat, then the column
- a page as a column is as see-through as the other columns, its search and chat too; a profile a little more
- a profile in a column has its cover behind its header; without one, the glow
- on a phone nothing of this exists, also after using columns
- a profile as a page has the clearer glass too, and its words a shadow over the cover
- a dark cover is hardly darkened
- a white cover is darkened enough to read the words
- a cover that cannot be read still shows, darkened
- the post waits while a feed's details are open over it, and goes on after

`tests/sheets.spec.ts`:

- drawers of a post, the menu and the composer are in the middle of the window, without a line
- the drawers opened from the composer or the comments are there too, also when these are a column
- so are the ones of the pages: a profile, Messages, Discover, a report
- (in the three above) a drawer as tall as what it holds has the same room above and below it
- the emoji drawer: its header and names are glass, and the names touch the header while scrolling
- Settings: what scrolls ends round, with a margin
- the menu: the line of a group goes on after its name, to the same margin, at the middle of the name
- Feeds as a column: the header says small which part is on screen, inside the column

**`smoothdesk.spec.ts`**

- a drawer that changes its view or its height stays in the middle, growing little by little
- Discover: some section fills the page at every instant, also when another tab is chosen half way, on a slow computer
- the light behind the app comes also when Home is left before the feed is there, or as soon as its first post is there
