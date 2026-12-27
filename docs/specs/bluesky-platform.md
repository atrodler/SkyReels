# Bluesky's services: what the official docs say

What **Bluesky Protocol Services** (`https://bsky.network/docs/…`, run by Bluesky PBC) says that matters to SkyReels, and whether the app follows it. Read on **2026-12-27**; the pages change (news in `https://bsky.network/blog`), so check the page before relying on a number. Older knowledge of these services gives way to this file.

**Code:** `src/services/` (`atp.ts`, `identity.ts`, `handleServer.ts`, `networkPulse.ts`, `account.ts`).

## Where to ask (`docs/api-directory`, `docs/entryway`, `docs/relay`)

| Service | Address | In the app |
|---|---|---|
| Account's server (writes, and signed-in reads passed on with `atproto-proxy`) | the PDS in the account's DID document; `https://bsky.social` stands in for all of Bluesky's (`*.host.bsky.network`) | everything signed in |
| Public reads, no sign-in | `https://public.api.bsky.app` (cached, preferred over `api.bsky.app`) | a second opinion on a handle |
| Relay | `https://relay1.us-east.bsky.network` (current); `https://bsky.network` is the original, still used | server state, Trends' network card |
| Jetstream | v2 `jetstream.us-east` / `jetstream.us-west`; v1 `jetstream1.us-west`, `jetstream2.us-east` (`.bsky.network`) | v1, see below |
| Video | `https://video.bsky.app` | uploads |
| Messages | `did:web:api.bsky.chat#bsky_chat` | chats |

- **A handle on Bluesky's servers is only `.bsky.social`** and those servers must be shown to people as "bsky.social": what `docs/specs/profile.md` (*Name and server*) does.

## Limits (`docs/rate-limits`)

- Writing: 5,000 points an hour, 35,000 a day per account (create 3, update 2, delete 1): about 1,666 likes an hour.
- Requests to the account's server: 3,000 per 5 minutes per IP. Too many: HTTP 429.
- Handle changes: 10 per 5 minutes, 50 a day. Signing in: 30 per 5 minutes, 300 a day.
- A file: 50 MB at most on the server.

## Followed already

- **Hide From Algorithmic Feeds** writes `app.bsky.actor.contentVisibilityDeclaration`. Topic feeds and lists need not check it, so Explore's topics don't. **A "recommended for you" of our own would have to.**
- **Hide from logged-out users** (`!no-unauthenticated`): the app shows nothing without signing in.
- **Video:** the recommended way (sent to the video service, waits until it is ready, then posts). The account needs a verified email, and there is a daily limit.
- **Dates** (`docs/about-bluesky-content/timestamps`, since 2026-12-27): whoever posts writes `createdAt` and can lie, so a date after Bluesky received the post (`indexedAt`) is replaced by that one; an older date stays (`postDate` in `mappers.ts`, posts and comments). Before, a post dated in the future said "just now" until that day. Following by *Time* sorts by `indexedAt`.
- **Threadgates:** up to 5 rules; none = anyone, empty = nobody.
- **Developer guidelines:** reporting, blocking and deleting are in the app. Also asked: a public contact email someone reads, and no name like "Bluesky-Something" ("SkyReels for Bluesky" is fine).

## Not followed yet

- **Jetstream v2** is recommended for new projects. Trends' network card uses v1, which still runs with no end date announced. v2 has another address, message format and filter names; nothing to gain for that card today.
- **LIVE** (`app.bsky.actor.status`): the badge shows only if the link's domain is on Bluesky's approved list. To respect if LIVE is built.
