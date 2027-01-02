# Messages

The Messages page: the conversation list and its header, an open chat, the long-press menu on a message, requests and "New message".

**Code:** `src/components/messages/` (`ActivityTab.tsx` the page, `ConversationList.tsx`, `ChatView.tsx`, `MessageMenu.tsx`, `NewMessageDrawer.tsx`, the group files under *Group chats*), `src/services/chat.ts`, the chat calls in `src/services/atp.ts`, `src/hooks/useKeyboardFrame.ts`.
**Without an account** it changes: [`signed-out.md`](signed-out.md).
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

**Frosted glass (owner 2026-12-29, phones):** `[data-bar-glass]` (`src/index.css`): 40 % dark tint, 20 px blur, ending in a straight line with a thin lit edge and a soft shadow (`[data-bar-edge]`; before, round corners, then sides curving down), like a scrolled profile's bar. It is always there in an open chat; over the conversations only once they are scrolled (owner 2026-12-29, third round): at rest there is a small blue glow behind the inboxes instead (`[data-tabs-glow]`, 190 × 74 px), and one fades into the other. Big screens keep theirs.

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

- **Glows:** the other person's profile glow (`useGlow`: their photo + their first posts with a picture, blurred) comes out of the top left corner; mine comes out of the bottom right (`CornerGlow` in `src/components/profile/ProfileGlow.tsx`, `[data-chat-glow="peer" | "me"]`).
- **My bubbles** are filled with my profile's colour.
- **Their bubbles** are **solid dark grey** `#262628` (owner: not glass), with a 1.5 px ring in their profile's colour.
- The colours come from `useProfileHue` → `profileGradient`, set as `--chat-mine` / `--chat-theirs` on the chat. Until they are known, blue → violet.
- Text: Inter 13.5 px, bubbles `rounded-[20px]`; the last bubble of a group has a 6 px corner on its side.
- A message that is **a single emoji** shows on its own at 56 px, without a bubble (`isSingleEmoji`, `[data-big-emoji]`, owner 2026-12-07). An emoji with text keeps its bubble.
- Messages are grouped, with a pill for each day. A shared post shows as a mini reel (150×230): only the kind of post at the top left (Image · Video · Carousel · n · Text), a big play button in the middle for a video, and the author's photo + name at the bottom left; no caption (owner 2026-12-21). A text-only post shows its words. Tapping it opens the post viewer, and Close returns to the chat.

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
- A glass menu: **Reply · Copy · Translate · Delete for me · Report**.
- The pressed message is shown over the blur at exactly its own size and line breaks, even when it is long.
- My own messages have no Report. Delete for me removes the message from my view.
- Report opens the Report drawer (a category and a reason); a message always goes to Bluesky's moderators.
- Escape and back close the menu without doing anything.

## Requests

- **A request is only what someone else sends me** (owner 2026-12-31). Bluesky also gives the status `request` to a chat I open with someone new, until something is written: `toConversation` treats it as a chat like the others (`isUnwritten` while empty: in All only while it is open, then gone unless I wrote). Being added to a group is still a request.
- Shown as cards (`RequestCards`): **Accept** (moves it to your chats) · **Delete** · **Block** (asks first in a confirmation sheet, then writes a block and removes the request).
- **The dock's red dot and the side menu's badge** (dock design "S1", owner 2026-12-08, `docs/history/design/dock/options-4.png`) count only unread messages in accepted conversations that aren't muted: never requests or muted chats. The dot stays while on Messages, and goes off once every counted message is read.

## "New message" (`NewMessageDrawer.tsx`)

- Sections: **Frequent** (the people I talk to most; tapping one opens our existing chat) · **Following** · a people search (someone new starts a chat). Back closes the drawer.
- A **lock** marks people who don't take messages from me, read from their chat declaration (`User.chatAllowIncoming`: `all`, `following` or `none`). A person who only takes messages from people they follow shows the lock; with no chat setting, Bluesky's default is "people they follow". When starting a chat fails, the drawer says why in words.
- Only the Following / People list scrolls, inside its own rounded box (`[data-new-message-list]`), so its corners stay round.

## Group chats (owner 2026-12-27)

Design rounds: `docs/history/design/messages-groups/` (the owner chose **1: A + C**, **2: A**, and sheets 3 and 4 as drawn). Before, a group looked like a chat with one of its members, and what was written there went to all of them.

**Code:** `src/services/groupChats.ts` (the calls), `src/services/chatMappers.ts` (Bluesky's answers → `Conversation.group`, notices, replies), `GroupPicture.tsx`, `GroupDrawer.tsx`, `PeoplePicker.tsx`.

- **`peer` of a group is a stand-in** with the group's name and an id that is no account's (`group:<id>`): whatever is meant for a person (Frequent, Share, opening someone's chat) can't end up in the group. Share doesn't offer groups.
- **In the list:** two of its people's photos, one in front of the other, and a white counter with how many they are (it takes the place of the blue unread dot). The preview says who wrote it ("Mateo: …") or what happened. Swipe actions: Read · Group (its drawer) · Mute · Report (not in my own) · Leave; no Block.
- **The chat:** each person's name over their first bubble and their photo level with the last one (`[data-sender-name]`, `[data-sender-photo]`; both open their card), rings in each one's colour, glows of the two people who wrote last. What happens in the group shows as small notices (`[data-chat-notice]`, words in `noticeOf`). A notice that arrives makes the app look at the group again (new name, closed).
- **A message that answers another** shows it quoted in its bubble (also in chats with one person). To answer one: long press → **Reply** (first in the menu, owner 2026-12-27): the quote waits over the text field, inside the same box (`[data-replying-to]`), with an X; Escape takes it away too. Sent as `replyTo`. No Reply where nothing can be written (a closed group, one not joined yet).
- **Added by someone:** it waits in Requests with who added me: **Join · Decline (asks first) · Report**. It can be read before joining; a bar with Join / Decline takes the text field's place (`[data-group-bar]`). The same bar says when a group is closed.
- **The group's drawer** (tap the name in the header): people (the owner first, "added by"), Mute, Report, Leave. Tapping a person closes it and opens their card. The owner also has: the pencil (name, 50 letters), Add, remove someone (⋯ → Remove), requests to join, the invite link and Close the group.
- **Invite link:** made as "anyone, I approve each person"; under it, copy, *Only people I follow* and *I approve each person*. Its address is Bluesky's (`bsky.app/chat/<code>`). An invite link received in a chat shows as "Invitation to the group “X”"; joining from it is not built.
- **Leaving my own group closes it for good:** Bluesky doesn't let the owner leave an open one, so the app closes it first (`leaveGroup`); the sheet says so ("Close and leave").
- **New group:** a row in "New message" → name + people (`PeoplePicker`). A lock marks who takes no group invites (`User.chatAllowGroups`: their invites setting, or their messages setting when they have none). 100 people at most, me included. Refusals are said in words (`groupErrorText`), e.g. "Your account is too new to create groups".
- Reporting a group sends a `convoRef` in its owner's name, as Bluesky's app does.

## The dock and Messages

Tapping Messages in the dock again steps back: from a chat to its inbox → refresh → All. It never goes to another page (`docs/specs/navigation.md`).

## No demo conversations

The fake chats of Settings → Advanced → Demo Messages (`demoChat.ts`) were removed with the setting (owner 2026-12-20): Messages shows only real conversations.

<!-- behaviour-checklist:start -->
## Behaviour checklist

What the automated tests check for this part of the app, one line per test (`tests/<name>.spec.ts` in the `testing` branch). Each line is a behaviour that must keep working: a change that breaks one is a regression, not a new design. When a behaviour changes on purpose, change its test and this list together.

**`messages.spec.ts`**
- The header is a blue glow until the list is scrolled, then frosted glass; always glass in an open chat

- The list shows the real last message, grouped by day, with unread counts
- Back from another inbox returns to All, then to Home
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
- Requests are cards: Accept moves it to your chats, Block asks first and blocks the account
- Blocking a request writes a block and removes it
- A chat I open with someone new is not a request: in All while it is open, and there to stay once I write
- "New message": frequent people, people you follow, search, and a lock for who doesn't take messages
- A person who only takes messages from people they follow shows a lock; a failed start says why
- The dock’s red dot and the menu’s badge count only real unread messages, not requests
- An empty chat shows "No messages yet" in the middle; with the keyboard up the header stays in sight
- A chat left open on Messages does not take the swipes of another page

**`groups.spec.ts`**

- A group in the list has its own name, two photos, a counter and who wrote last; a chat with one of its people is apart
- Inside a group: names, photos, notices, what a message answers, and writing to everyone
- Reply in the message menu: the quote waits over the text field, can be cancelled, and goes with the message
- Added to a group: it waits in Requests; Join lets me write, Decline asks first
- A group's drawer: its people, mute, report the group, leave; nothing of the owner's
- Reporting a group sends the whole conversation in its owner's name
- My group: rename, remove someone, invite link and its rules, requests to join, close and open
- Leaving a group of mine says it closes for good, and closes it before leaving
- New group: a name and people; a lock for who takes no invites; a refusal says why; it opens when created

<!-- behaviour-checklist:end -->
