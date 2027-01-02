# The app without an account

What somebody who hasn't signed in sees: everything public, open; what needs an account asks to sign in.

**Code:** `src/services/atp.ts` (`isSignedOut`, `canRead`, `publicSession`, `SIGNED_OUT_FEEDS`, `mapPeople`), `src/services/signIn.ts` (`askToSignIn`, `requireAccount`, the texts), `src/components/app/SignIn.tsx` (the drawer, the box, the round logo), `src/components/shared/NeedsAccount.tsx` (something greyed that asks), `src/utils/queryCache.ts` (`rememberSignInPlace`).
**Design rounds:** `docs/history/design/signed-out/` (`round2-*`, `round3-*`; exact sizes and texts in `captures.spec.txt`).

Owner 2027-01-02: "debería poder ver todo lo de la página de Discover"; "cuando intentemos hacer una acción como darle like a algo o comentar nos pida iniciar sesión con un drawer (mobile) o popup (desktop)". **Nothing here changes for somebody signed in.**

## The rule

- **Reading is open, writing asks.** There is no login wall: the app opens on Home. `isSignedOut()` never changes while the page lives (signing in and out load it again), so it can be read in any render.
- Anything new that **writes, or reads something of mine**, starts with `if (!requireAccount('like', { post })) return;`. Something that would only ask is shown grey (`NeedsAccount`, 33 %) and a tap asks too. Something that is only mine (Library, My Feeds, Notifications, Messages, my profile) isn't there.
- Anything new that **asks Bluesky for data** must work on `https://public.api.bsky.app` or not be asked (`docs/specs/bluesky-platform.md`, *Without an account*). `tests/signedout.spec.ts` fails if something is asked that needs an account.
- The demo or "recommended" content is never invented: what Bluesky doesn't give without an account says so.

## What there is

| Where | Without an account |
|---|---|
| Home | Discover, opens first; its pill: "Discover" and the chosen one of the others. No Following, no Stories |
| The feeds | In this order (owner 2027-01-02): Discover (`whats-hot`), Catch Up (skyfeed.eu), What's Hot Classic, Bluesky Team. *Manage feeds* is grey. They don't count as saved anywhere. What's Hot Classic and Bluesky Team are mostly text, which *Hide Text-Only Posts* leaves out as always |
| Phone: top right | The round logo in the bell's place, opens the sign-in drawer. The logo is nowhere else (owner: "no hace falta que se repita") |
| Phone: dock | "+", Messages and Profile grey: each asks |
| Side menu / big screens' menu | Only *Discover*'s group, then the sign-in box above Settings. On big screens the logo with the app's name on top, and Home |
| A post | Like, repost, quote, save, follow ask. ⋯: Save, Hide, More / Less like this, Mute, Block, Report grey; Translate, Copy text, the playback options and Share work. Share has no people to send it to |
| Comments | Read; the writing bar is a pill "Sign in to join the discussion" |
| Search | People and feeds; in the posts' place a card "Posts need an account" |
| People | Starter packs and suggested accounts (by topic: Bluesky has no suggestions for nobody) |
| Profiles | All but what I would do to them (Message, Follow ask; ⋯ partly grey) and their likes |
| Settings | A card "Sign in or create an account" instead of mine; Display, About and Network Status work, as does everything kept on the device; the rest is grey. No Log Out. Opens on Display on big screens |
| An address that needs an account (`/notifications`…) | Home with the sign-in drawer; signing in goes there |
| A feed made for each person ("Mutuals") | "This feed is made for each person" and *Sign in*, instead of an error |

- **Adult content is always hidden**, and the labels' warnings are Bluesky's default ones (`SIGNED_OUT_OPTS`, `src/hooks/usePreferences.ts`).
- **People who ask not to be shown without an account** (`!no-unauthenticated`, Privacy in Settings) are left out of feeds, searches and lists, also quoted or reposting; their profile says "Only for people signed in".

## Signing in

- The drawer (phones) or window of 400 px in the middle (big screens) says what for ("Sign in to like") and has *Sign in with Bluesky* where it works (`docs/specs/navigation.md`), *Use an app password* and *Create an account* (bsky.app).
- **After signing in the app is where it was**: the post, page or profile (`rememberSignInPlace`). Closing the drawer forgets it.
- Signing out, deactivating or deleting the account leaves the open app, not a login page. An account whose session ended isn't "without an account": the login asks for that account again.

## My account turned off somewhere else

Owner 2027-01-02, `docs/history/design/names-notices/account-off.jpg`. Deactivated by its owner in another app, or suspended by Bluesky's moderation: before, the app was empty or asked to sign in, with no reason. Now **a card in Home's feed place** says it (`src/components/app/AccountOff.tsx`), with the rest of the app around it.

- **How it is known** (`src/services/accountOff.ts`, `src/services/atp.ts`; Bluesky's server code): deactivated, the session is renewed with `active: false` and the profile is refused (`AccountDeactivated`); suspended, renewing the session is refused (`AccountTakedown`). A session that can't be renewed for another reason is checked against the public profile, and if the account is there the login page opens as always. While the app is open, any 401 with those names says it too.
- **Deactivated:** *Reactivate my account* does it there, only with the main password's session; with an app password or Sign in with Bluesky (Bluesky refuses it) the button is *Reactivate it on Bluesky* and opens bsky.app. Coming back to SkyReels looks again, and opens it if it is on.
- **Suspended:** *Ask Bluesky to review it* opens bsky.app: the appeal is written there, when signing in.
- *Switch account* opens Accounts; *Log out* signs this one out. Switching to an account that is turned off opens it with its card.
- Liking, posting, following, saving and the like do nothing but say "Your account is suspended" (`requireAccount`). The photo is the generic one: Bluesky doesn't give the profile.

## Behaviour checklist

**`signedout.spec.ts`**
- The app opens on Discover, with its feeds in their order, and nothing that needs an account is asked for
- On a phone the logo takes the bell's place, and New post, Messages and Profile are off: each asks to sign in
- The side menu keeps only Discover, the box to sign in and Settings
- Like, repost and the post menu ask to sign in; translating, copying and the playback options don't
- Comments are read, and answering or liking one asks to sign in, saying whom it goes to
- The search finds people and feeds and says that posts need an account; Follow asks to sign in
- People has starter packs and suggested accounts, more of both, and none of what I would know of them
- Settings: the card signs in, what is kept in the account is off and what is kept on the device works
- No feed shows as saved, and one made for each person says that it needs an account
- People who ask not to be shown without an account aren't in the feed, and their profile says so
- Places that need an account ask to sign in, and signing in goes there
- The menu has the app's name, Discover and the box to sign in; what asks opens in the middle; the shortcuts ask too
- Settings opens on Display

**`accountoff.spec.ts`**
- A deactivated account says so, keeps its name and is turned on again from there
- With an app password it is turned on again in Bluesky, and coming back opens the app
- A suspended account says so instead of the login page; it asks Bluesky, and can't post
- From the notice: another account, or out of this one
- Turned off while the app is open: the first thing refused says it
- A session that can't be renewed for another reason still asks to sign in
- On a big screen the notice is in the post's place, with the menu beside it

**`tests/unit/signedOut.unit.ts`**

- With an account they are as anybody, and without one they are left out, also when quoted or reposting
