# Messages

The Messages page: the conversation list and its header, an open chat, the long-press menu on a message, requests and "New message".

**Code:** `src/components/messages/` (`ActivityTab.tsx` the page, `ConversationList.tsx`, `ChatView.tsx`, `MessageMenu.tsx`, `NewMessageDrawer.tsx`), `src/services/chat.ts`, `src/services/demoChat.ts`, the chat calls in `src/services/atp.ts`, `src/hooks/useKeyboardFrame.ts`.
**Final design (1.0):** `docs/design/messages/` (`messages.png`, `chat.png`). **Design rounds:** `docs/history/design/messages/` (`README.md`, `final.png`, header and badge mockups), `docs/history/design/chat-style/`, `docs/history/design/round-12-15/chat-glow.png`.

## The design (owner, confirmed 2026-12-05)

The owner chose one main option (`docs/history/design/messages/README.md` + `final.png`) and rejected the alternatives. It has:
- a Settings-style glass list, grouped by day;
- swipe a row to act on it;
- double tap a message for ❤️; long press for reactions and a glass menu;
- requests as cards;
- a glass "New message" drawer.

It was built in four stages (all done): the list, the chat look, the long-press menu, requests + New message.

## Header (design "H4 · A", owner 2026-12-05)

Mockup: `docs/history/design/messages/header-h4-spacing.png`.

- **The inbox pill** (`ConversationFilterSegment`) is centred on the screen: All · Unread · Requests.
  - The active inbox is white, with its name and its count; the others show an icon only.
  - Counts (design "B4", owner 2026-12-05, `docs/history/design/messages/header-badges.png`): an inbox with something new has a blue icon and a glowing blue line under it (`[data-new]`).
  - The pill is roomier than Explore's (`px-1.5 gap-2`, 40 px per icon).
  - When the active tab's name would make the pill touch the side buttons (measured from hidden copies, `PILL_SIDE_ROOM`), the active tab drops its name and keeps icon + count.
  - If even that doesn't fit (narrow phones), the icons come closer (`tight`: `px-1 gap-1`, 34 px).
  - On a 390 px phone no inbox keeps its name. The tests check 390 and 360 px.
- **"New message"** sits at `left-[60px]`, next to the menu button.
- **Search** sits at `right-[60px]`, next to the bell. It opens a field between them (`left/right-[108px]`), and the magnifier becomes an X. Closing it (X or back, back step `messagesSearch`) clears it.
- **Swiping sideways changes inbox** All → Unread → Requests, like Explore's sections (`MessagesSwipeHandle.subTabMover`): the list slides out and the next one slides in. It never changes page: past the last inbox, the swipe opens the notifications panel.

## Conversation list (`ConversationList.tsx`)

- Rows show the real last message (each preview says what the message is; before, every one said "Sent an attachment"), grouped by day, with unread counts. Requests are not in All. Text sizes (owner 2026-12-07, smaller): name 13.5 px, preview 12 px, time 10.5 px.
- The list never shows a failed load as empty:
  - `getConversations` and `getChatMessages` throw on failure;
  - the list retries 3 times, then offers "Try again";
  - it reloads when you come back after a minute.

### Swipe actions on a row

Swiping a row left shows its actions. A swipe that starts on a row opens its actions instead of changing inbox (`data-no-tab-swipe`). A short drag closes them again.

**Since 2026-12-16 (owner)**, left to right:

| Action | When | Colour | What it does |
|---|---|---|---|
| Read | only while unread | — | Marks the conversation read |
| **Profile** | always | blue | Opens the profile card (`handleUserClick`) |
| Mute / Unmute | always | yellow, black text | Mutes the conversation |
| **Block** | always | red | The same confirmation sheet as requests; blocks the account and leaves the conversation |
| **Report** | always | red | The Report drawer titled "Report conversation" (`ReportTarget.title`) |
| Delete | always | red | Leaves the conversation, after a confirmation sheet (back closes the sheet) |

- **Report** sends the peer's last message as a `messageRef` (`Conversation.lastMessageId`), so the moderators see the conversation. When the last message is mine or deleted, it reports the account instead.
- Each action is one word. The buttons shrink to fit the row (`actionWidth`, at most 54 px, measured with a ResizeObserver), `[data-convo-action]`.
- The actions have the same room on both sides (`ACTIONS_PAD`). The slid row keeps 18 px round corners (`[data-moved]`).

## An open chat (`ChatView.tsx`)

### Look: design "M3" (owner, since 2026-12-15)

Mockup: `docs/history/design/round-12-15/chat-glow.png`.

- **Glows:** the other person's profile glow (`useGlow`: their photo + their first posts with a picture, blurred) comes out of the top left corner; mine comes out of the bottom right (`CornerGlow` in `src/components/profile/ProfileGlow.tsx`, `[data-chat-glow="peer" | "me"]`). A demo conversation uses only the photo.
- **My bubbles** are filled with my profile's colour.
- **Their bubbles** are **solid dark grey** `#262628` (owner: not glass), with a 1.5 px ring in their profile's colour.
- The colours come from `useProfileHue` → `profileGradient`, set as `--chat-mine` / `--chat-theirs` on the chat. Until they are known, blue → violet.
- Text: Inter 13.5 px, bubbles `rounded-[20px]`; the last bubble of a group has a 6 px corner on its side.
- A message that is **a single emoji** shows on its own at 56 px, without a bubble (`isSingleEmoji`, `[data-big-emoji]`, owner 2026-12-07). An emoji with text keeps its bubble.
- Messages are grouped, with a pill for each day. A shared post shows as a mini reel; tapping it opens the post viewer, and Close returns to the chat.

*Before M3* (owner 2026-12-07, `docs/history/design/chat-style/options-4.png` + `implemented.png`), every chat had the same fixed colours:
- background "F1" (`GLOW`): a blue glow from the top left and violet from the bottom right, near-black;
- my messages "G1": filled with the blue → violet `GRADIENT`;
- theirs: see-through glass `bg-white/10` with "G6"'s 1.5 px gradient border (`RING_STYLE`, a masked ring so the glass stays see-through).

M3 replaced those colours; the sizes and shapes above stayed.

### Behaviour

- **Header:** tapping the person opens **the profile card, not the full profile** (owner 2026-12-16; App passes `handleUserClick` as `onUserInfoClick`).
- **Sticking to the bottom:** the chat stays at the bottom while the reader is there (`stickToBottom`). Content growing never unsticks it; only scrolling up does. While reading further up, new messages raise "↓ N new" instead of jumping.
- **Double tap** on a message sends ❤️, with the heart animation. A second double tap doesn't send it twice.
- **Composer:** text and emoji. The emoji drawer opens over the whole app, above the dock and the top buttons (a tap there hits the drawer). **No "+" for media**: Bluesky DMs can't carry photos or videos (the lexicon allows only a post or a join link). It stays out until Bluesky supports it (owner 2026-12-09; it used to explain why).
- **Empty chat** (owner 2026-12-15): "No messages yet" and its icon in the middle of the screen (`[data-chat-empty]`, over the whole chat, not inside the list).
- **Swipes:** in an open chat, a sideways swipe opens the notifications panel or the menu, never another page. A chat left open on Messages does not take the swipes of another page.

### The keyboard (owner 2026-12-15)

On a phone browser, the page keeps its size when the keyboard comes up, and only the visible part shrinks and slides up. With a chat open, the app's root follows the visible part (`src/hooks/useKeyboardFrame.ts`): as tall as `visualViewport.height`, moved down by its `offsetTop`.

The result: the menu, the bell, back and the person's name stay on top, and the text field sits on the keyboard. The Android app resizes the page itself, so this changes nothing there.

## Long press on a message (`MessageMenu.tsx`)

- A **reactions bar**. Tapping a reaction I already sent takes it back, as does tapping my chip under the message.
- **"+"** opens the emoji drawer to pick any emoji as a reaction.
- A glass menu: **Copy · Translate · Delete for me · Report**.
- The pressed message is shown over the blur at exactly its own size and line breaks, even when it is long.
- My own messages have no Report. Delete for me removes the message from my view.
- Report opens the Report drawer (a category and a reason); a message always goes to Bluesky's moderators.
- Escape and back close the menu without doing anything.

## Requests

- Shown as cards (`RequestCards`): **Accept** (moves it to your chats) · **Delete** · **Block** (asks first in a confirmation sheet, then writes a block and removes the request).
- **The dock's red dot and the side menu's badge** (dock design "S1", owner 2026-12-08, `docs/history/design/dock/options-4.png`) count only unread messages in accepted conversations that aren't muted: never requests or muted chats. The dot stays while on Messages, and goes off once every counted message is read.

## "New message" (`NewMessageDrawer.tsx`)

- Sections: **Frequent** (the people I talk to most; tapping one opens our existing chat) · **Following** · a people search (someone new starts a chat). Back closes the drawer.
- A **lock** marks people who don't take messages from me, read from their chat declaration (`User.chatAllowIncoming`: `all`, `following` or `none`). A person who only takes messages from people they follow shows the lock; with no chat setting, Bluesky's default is "people they follow". When starting a chat fails, the drawer says why in words.
- Only the Following / People list scrolls, inside its own rounded box (`[data-new-message-list]`), so its corners stay round.

## The dock and Messages

Tapping Messages in the dock again steps back: from a chat to its inbox → refresh → All. It never goes to another page (`docs/specs/navigation.md`).

## Demo conversations

Settings → Advanced → **Demo Messages** mixes fake chats and requests into Messages, to try every part of it.
- `src/services/demoChat.ts`; ids start with `demo-…`; they live in memory only.
- Components call `src/services/chat.ts`, which keeps demo conversations away from Bluesky: nothing is sent.
- Turning the setting on fills Messages right away. A demo chat includes a shared photo post, and my message gets an answer a few seconds later.

It is a development aid, not part of the released app.

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`messages.spec.ts`**

- The list shows the real last message, grouped by day, with unread counts
- Unread, Requests and the search field filter the list
- The header: the inbox pill is centred and never touches New message or search${phoneWidth ? 
- Swiping a conversation left shows Read, Mute and Delete, and they are sent to Bluesky
- A short drag closes the actions again, and back closes the delete sheet
- A finger swipe on a conversation opens its actions without changing tab; elsewhere it changes inbox, never the page
- Tapping Messages in the dock again: a chat → its inbox → refresh → All, never another page
- In an open chat a sideways swipe opens the notifications or the menu, never another page
- The chat: grouped bubbles, day pill, reactions, and a shared post that opens like a feed post
- Double tap on a message sends ❤️ with the heart animation
- A message that is a single emoji shows big, without a bubble
- New messages while reading further up show "↓ N new" instead of jumping
- Long press on a message: reactions bar (tap again to take it back) and the glass menu
- Swipe actions: Profile, Mute, Block, Report, Delete in that order, fitting the row; each one works
- Tapping the person in an open chat's header opens the profile card, not the full profile
- No + in the composer until Bluesky messages can carry photos or videos
- The emoji drawer opens over the whole app and adds emojis to the message
- Demo messages (Settings → Demo Messages): fake chats and requests that never reach Bluesky
- Requests are cards: Accept moves it to your chats, Block asks first and blocks the account
- Blocking a request writes a block and removes it
- "New message": frequent people, people you follow, search, and a lock for who doesn't take messages
- Turning Demo Messages on in Settings fills Messages right away
- A person who only takes messages from people they follow shows a lock; a failed start says why
- The dock’s red dot and the menu’s badge count only real unread messages, not requests
- An empty chat shows "No messages yet" in the middle; with the keyboard up the header stays in sight
- A chat left open on Messages does not take the swipes of another page

<!-- behaviour-checklist:end -->
