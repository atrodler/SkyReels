# Bluesky's services: what the official docs say

What **Bluesky Protocol Services** (`https://bsky.network/docs/…`, run by Bluesky PBC) says that matters to SkyReels, and whether the app follows it. Read whole on **2026-12-27**, together with the protocol's own docs and the list of everything Bluesky's API answers (*Sources*, at the end). The pages change (news in `https://bsky.network/blog` and `https://atproto.com/blog`), so check the page before relying on a number. Older knowledge of these services gives way to this file.

**Code:** `src/services/` (`atp.ts`, `identity.ts`, `handleServer.ts`, `networkPulse.ts`, `account.ts`).

## Where to ask (`docs/api-directory`, `docs/entryway`, `docs/relay`)

| Service | Address | In the app |
|---|---|---|
| Account's server (writes, and signed-in reads passed on with `atproto-proxy`) | the PDS in the account's DID document; `https://bsky.social` stands in for all of Bluesky's (`*.host.bsky.network`) | everything signed in |
| Public reads, no sign-in | `https://public.api.bsky.app` (cached, preferred over `api.bsky.app`) | a second opinion on a handle |
| Relay | `https://relay1.us-east.bsky.network` (current); `https://bsky.network` is the original, still used | server state, Trends' network card |
| Jetstream | v2 `jetstream.us-east` / `jetstream.us-west`; v1 `jetstream1.us-west`, `jetstream2.us-east` (`.bsky.network`) | v1, see below |
| Video | `https://video.bsky.app` | uploads |
| Pictures | `https://cdn.bsky.app/img/…` | shown everywhere. **No CORS** (checked 2027-01-01): a page can show them but not read their pixels; `video.bsky.app` covers can be read. To read one, ask its author's server for the original: `src/services/originalFile.ts` |
| Messages | `did:web:api.bsky.chat#bsky_chat` | chats |

- **A handle on Bluesky's servers is only `.bsky.social`** and those servers must be shown to people as "bsky.social": what `docs/specs/profile.md` (*Name and server*) does.

## Limits (`docs/rate-limits`)

- Writing: 5,000 points an hour, 35,000 a day per account (create 3, update 2, delete 1): about 1,666 likes an hour.
- Requests to the account's server: 3,000 per 5 minutes per IP. Too many: HTTP 429.
- Handle changes: 10 per 5 minutes, 50 a day. Signing in: 30 per 5 minutes, 300 a day.
- A file: each server decides (`blobUploadLimit` in `com.atproto.server.describeServer`; 300 MB by default since August 2026).
- A post: 300 characters as people count them, 4 pictures in `embed.images` (2 MB each) or 10 in `embed.gallery` (the record allows 20), or 1 video (300 MB). A link card's picture: 1 MB. A tag: 64 characters.
- How many per request: `getProfiles`, `getPosts`, `getStarterPacks` 25; `getRelationships` 30; feeds and lists 100 (default 50); suggested starter packs 25 and suggested accounts 50, with no next page (`peopleSuggestions.ts` goes on by topic); reasons in a report 20,000 characters.
- A list ends when no `cursor` comes back. **A page with nothing in it but with a `cursor` is not the end.**
- An error is JSON (`error`, `message`), but a server in trouble may answer with a web page. On 429 wait what `Retry-After` says; 501 is never worth retrying.

## The library's list of addresses is trimmed (2026-12-28)

`@atproto/api` carries the description of every address of the network and read them all, three times, at start. The build leaves out what the app never calls (moderators' and administrators' tools, private spaces, phone contacts) and the explanatory texts, and reads the list once: `scripts/trim-lexicons.ts` (917 → 574 KB). **To use an address of a group in `UNUSED`, take it off that list**, or the call fails with "Lexicon not found"; `tests/unit/lexicons.unit.ts` says so. Not in `npm run dev`, which has the whole library.

## Followed already

- **Hide From Algorithmic Feeds** writes `app.bsky.actor.contentVisibilityDeclaration`. Topic feeds and lists need not check it, so Explore's topics don't. **A "recommended for you" of our own would have to.**
- **Hide from logged-out users** (`!no-unauthenticated`): the app shows nothing without signing in.
- **Video:** the recommended way (sent to the video service, waits until it is ready, then posts). The account needs a verified email, and there is a daily limit.
- **Dates** (`docs/about-bluesky-content/timestamps`, since 2026-12-27): whoever posts writes `createdAt` and can lie, so a date after Bluesky received the post (`indexedAt`) is replaced by that one; an older date stays (`postDate` in `mappers.ts`, posts and comments). Before, a post dated in the future said "just now" until that day. Following by *Time* sorts by `indexedAt`.
- **Hidden data of photos** (EXIF: place, camera) is the app's job to remove, the server doesn't: `src/utils/photoMetadata.ts` (2026-12-27).
- **Without an account** (checked 2027-01-02, `docs/specs/signed-out.md`): `https://public.api.bsky.app` answers profiles, an author's posts, threads, feeds and their details, trends, people search, starter packs, who liked a post and who follows whom. It refuses searching posts (403), suggested users (422) and a person's likes; `getSuggestions` comes empty. Feeds made for each person (Mutuals, OnlyPosts) answer 401 `AuthRequiredError`.
- **Signing out** ends the session on the server too: OAuth `revoke`, app password `com.atproto.server.deleteSession` (2026-12-27; offline, it is only forgotten on the device).
- **Group chats** (`chat.bsky.group.*`, 2026-12-27): `docs/specs/messages.md`. `convo.members` brings only a few people (`getConvoMembers` has all); there is no group picture; people added must accept; the owner can leave only a closed group, which then stays closed.
- **Threadgates:** up to 5 rules; none = anyone, empty = nobody.
- **Developer guidelines:** reporting, blocking and deleting are in the app. Also asked: a public contact email someone reads, and no name like "Bluesky-Something" ("SkyReels for Bluesky" is fine).

## Not followed yet

Found by comparing the docs with the code on 2026-12-27; the ones worth doing are in `TASKS.md` (section 2).

| What | What happens today |
|---|---|
| **Posting more than 4 photos** (`app.bsky.embed.gallery`, up to 10, Bluesky 1.123) | Galleries are shown (`picturesOf`, 2026-12-27); the composer still offers 4 |
| **Edited posts** (`editedAt`, `getPostVersions`) | Shown with their new text, with nothing that says they were edited |
| **Muting only reposts or only quotes** (`muteActor` with `onlyReposts` / `onlyQuoteposts`) | Not offered; `viewer.mutedOnlyReposts` / `mutedOnlyQuoteposts` not shown |
| **Drafts on the account** (`app.bsky.draft.*`) | Drafts live on the device. Pictures and videos would stay on the device either way (`draftEmbedLocalRef`) |
| **Videos in parts** (`startUpload` → `uploadPart` → `finishUpload`) | Sent in one piece: a cut connection starts again from zero. The daily limit (`getUploadLimits`) is not asked before |
| **OAuth permissions** | Asks for `transition:generic`, `transition:chat.bsky`, `transition:email`; see *Coming* |

- **Jetstream v2** is recommended for new projects. Trends' network card uses v1, which still runs with no end date announced. v2 has another address, message format and filter names; nothing to gain for that card today.
- **LIVE** (`app.bsky.actor.status`): the badge shows only if the link's domain is on Bluesky's approved list. To respect if LIVE is built.

## Coming (roadmap of 2026-12-23, first half of 2027)

- **The old OAuth permissions (`transition:…`) will go.** The new way is permission sets: `include:app.bsky.authFullApp?aud=did:web:api.bsky.app%23bsky_appview`, chat and reports asked for apart, `blob:*/*` for pictures. Everybody signs in again when an app's permissions change, and people may refuse some: read what was granted (`scope`).
- **The account's server will stop passing on Bluesky requests by itself:** `app.bsky.*` reads will need `atproto-proxy: did:web:api.bsky.app#bsky_appview`. Chat, feed feedback and other labelers' reports already say theirs.
- **The preferences kept in the account's server** will move elsewhere too.
- `bsky.social` may stop answering for all of Bluesky's servers: an account has to be found by its handle → DID → server.
- **Spaces** (private data shared with chosen people, in beta since 2026-12-01): access control, not encryption; only with OAuth, never with an app password.
- `@atproto/lex` is the library recommended for new apps. `@atproto/api` goes on working, with security fixes only once `lex` reaches 1.0: no hurry.

## Building on the protocol: the rules

- **Sign in:** OAuth is the way; app passwords are deprecated. For an app that lives only in the browser (ours) Bluesky ends the session after **2 weeks at most**, whatever the app does: signing in again is expected, not a fault. Tokens are used once: two tabs must not renew at the same time (the library locks).
- **Never point to people by handle:** records and links use the DID; the handle can change. A handle counts only if both sides agree (the domain names the DID and the DID names the handle); if not, it is `handle.invalid`.
- **Reading records:** ignore fields that aren't known, and expect kinds that don't exist yet: an unknown embed needs something to show instead of nothing.
- **Writing records:** read, change, write (never drop what other apps saved); never add fields of our own to `app.bsky.*` records.
- **Rich text** counts bytes in UTF-8, the end not included, with no overlaps; an @mention that doesn't exist stays as plain text.
- **Labels:** one on the account covers everything; one on the profile record only its picture and texts. Expired and negated ones don't count. A report must respect what the labeler accepts (`reasonTypes`, `subjectTypes`): `src/utils/reportReasons.ts` does.
- **Pictures** come from `https://cdn.bsky.app/img/…`, never from the account's server (`getBlob`).
- **Blocks and follows are public; mutes are private.** Messages are not encrypted.
- **Don't use** `getGroupedNotifications`: marked unstable.
- **App stores** ask for terms and a privacy policy; `tos_uri` and `policy_uri` show them on Bluesky's sign-in page too.

## Sources (2026-12-27)

- **Read whole:** the 46 pages of `bsky.network`; from `atproto.com` (through its public source, `github.com/bluesky-social/atproto-website`) all guides, specifications, articles and the 67 blog posts; from `bsky.social` about, community guidelines, press, embeds, terms and privacy; the README and OAuth guide of `@atproto/api`, the READMEs of Tap, the relay and Jetstream.
- **Read as a list:** `endpoints.bsky.app` (which `docs.bsky.app` now points to): every address with its description, parameters and limits, and the shape of the answers for profiles, posts, embeds, notifications, drafts, lists and chat. The moderators' tool (Ozone) and Jetstream: only what each address does.
- **Not read** (not reachable from the work session): `standard.site`, `roost.tools`, `leaflet.pub`, `atmospheregroups.org` and the IETF drafts. The GitHub discussions linked from the articles were not read either.
