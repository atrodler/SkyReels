# Messages redesign — main option (owner, 2026-12-05)

`final.png` is the approved main option; `before.png` is how Messages looked before.
The owner asked to keep this as the plan to implement, but to see other layouts
first, so **don't start building it until the owner confirms which one to build**.

Mockups are HTML rendered with Playwright: `node docs/history/design/messages/mockup-final.cjs`
(writes `final.html`/`final.png` next to it). `capture-current.spec.ts.txt` is the
Playwright spec used to screenshot the current screens with 7 fake conversations
(copy it into `tests/` as `zz_msg.spec.ts` and run with `OUT=<dir>`).

## 1 · Conversation list (`components/ActivityTab.tsx`)

- Look: the post menu / Settings glass (T2). Soft blue radial glow at the top of the screen.
- Header on the top grid: menu (x=12), title "Messages" at x=72, compose (pen) 48 px left of the bell.
- L1 segment under the header: **All** (inbox) / **Unread** (count) / **Requests** (count);
  the chosen one grows and shows its name (same `Segment` style as the post menu, box `bg-black/70`).
- Search field `bg-white/5`, 40 px, rounded 12.
- Conversations grouped by day in Settings-style cards (`bg-white/5 border-white/10 rounded-[20px]`),
  section labels "TODAY" / "THIS WEEK" (11 px, black weight, uppercase, gray).
- Row: 48 px avatar; name 15 px bold; time right (blue + bold when unread); preview 13 px,
  "You: " prefix for my own last message, a small clapperboard icon when the last message is a shared post.
  Unread: blue glowing dot on the avatar + blue count pill at the right; read rows in grays.
- **Swipe a row left** → three square buttons: **Read** (blue, glow), **Mute** (white/15), **Delete** (red, trash).
  - Delete = `chat.bsky.convo.leaveConvo`. The owner found "Leave" unclear, so it is called **Delete**, and it
    asks first in a glass bottom sheet: avatar with a red trash badge, "Delete the conversation with X?",
    "It's removed from your list. X keeps it and, if they write again, it appears again.",
    red **Delete** button (glow) + **Cancel**.
- Long press on a conversation does **nothing special** (the owner rejected the peek preview).
- Bug to fix with it: `getConversations` in `services/atp.ts` shows "Sent an attachment" for every
  message (`a?.text || a?.embed ? … : ''` operator precedence).

## 2 · Open chat

- Background: radial glow in the peer's avatar color at the top (+ a faint blue one lower right) over `#050505`.
- Header: transparent (gradient from black/70), back button at x=60, then a glass pill with avatar 32 + name + @handle.
- Peer messages: glass bubbles tinted with the peer's color (gradient of their color at ~15 % + border at ~25 %).
  Mine: blue gradient `#3b82f6 → #2563eb` with a blue glow. Consecutive messages are grouped
  (small inner corners); time under the last of each group; day pill ("Today") in glass.
- Shared posts (`app.bsky.embed.record`) as mini reels: 150×230, rounded 18, duration badge, play button,
  author + caption at the bottom; tapping should open it like the feed.
- **Double tap a message = ❤️ reaction**, with the feed's heart (`animate-heart-beat`, red glow); the
  reaction shows as a small chip under the bubble. Reactions: `chat.bsky.convo.addReaction` / `removeReaction`.
- "↓ 2 new" glass pill bottom-right above the composer when new messages arrive while scrolled up.
- **Long press a message** (from M3): screen blurs (`bg-black/50 backdrop-blur`), the message stays sharp,
  above it a glass reaction bar (❤️ 😂 😮 😢 👍 🔥 +), below it a glass menu:
  Copy text · Translate · Delete for me (`deleteMessageForSelf`) · **Report message** (red).
  No "Reply": Bluesky chat has no replies.
- Composer: floating glass pill (`bg-white/[0.07] backdrop-blur-2xl`), + (attach), emoji, text, blue round send with glow.

## 3 · Requests and new message

- Requests (segment "Requests", convos with `status: 'request'`): note "People you don't follow. They don't
  know if you read their message until you accept it."; each request is a glass card with avatar, name,
  @handle · "follows you" / "N mutuals", time, the message in a dark box, and **Accept** (white) /
  **Delete** (white/10) / block (red square) — `acceptConvo`, `leaveConvo`, block.
- New message (pen button): glass bottom drawer like Settings (handle, title "New message", white "DONE" pill),
  search people, "FREQUENT" 4-column grid of 56 px avatars, "FOLLOWING" list card; people who only accept
  messages from people they follow show "🔒 followers only" (`chat.bsky.actor.declaration` → `allowIncoming`).

## Build order (planned)

1. List (+ the "Sent an attachment" fix) · 2. Chat look, mini reels, double tap ❤️, "2 new" · 3. Long press
reactions/menu · 4. Requests + new message. Push each verified step to `testing`.
