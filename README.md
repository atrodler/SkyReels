<div align="center">

<img src="public/favicon.svg" width="84" alt="">

# SkyReels

**Bluesky, one post at a time.**

A full-screen client for [Bluesky](https://bsky.app): photos, videos, galleries and words, swiped up and down.<br>
For phones, tablets and computers.

<img src="docs/images/phone.webp" width="100%" alt="Four screens of SkyReels on a phone: a photo filling the Home feed, the Explore mosaic, a profile and a post's comments">

</div>

## Why SkyReels

Most Bluesky apps are lists of text. SkyReels gives each post the whole screen, so the pictures and videos people share there get the room they deserve. It uses your own Bluesky account: the people you follow, your feeds and your messages are already there when you sign in.

## What you can do

- **Watch your feeds.** Following, or any feed you have pinned. Videos start by themselves, galleries swipe sideways, a double tap likes, and holding your finger down clears the screen to leave only the post.
- **Read threads as a story.** A thread by one person opens as slides instead of a pile of separate posts.
- **Find something new.** A mosaic of topics made by the community, trends, people to follow, a directory of feeds, and search.
- **Join in.** Nested comments with photos and GIFs, quotes, reposts, and a share card with a QR code.
- **Post.** Photos with crop and ALT text, video, GIFs, threads, drafts, and a say in who can reply.
- **Talk.** Bluesky's direct messages and group chats, with reactions and shared posts.
- **Know who is who.** A small card shows what connects you with someone, and *Network identity* checks their handle and the server they are on.
- **Keep things.** Saved posts, likes, lists, starter packs and the history of what you have seen.

You can use several accounts, and each one stays separate.

<div align="center">
<img src="docs/images/more.webp" width="100%" alt="Four more screens: a photo gallery, writing a post, a person's card and their Network identity">
</div>

## On a big screen

On a tablet or a computer SkyReels spreads out: a side menu, the post in the middle, and comments, messages, a profile or notifications in columns beside it, which you can resize and pin. Nearly everything has a keyboard shortcut (press <kbd>?</kbd> to see them).

<div align="center">
<img src="docs/images/desktop.webp" width="100%" alt="SkyReels on a computer: the menu on the left, a photo in the middle and its comments on the right">
</div>

## Your privacy

SkyReels has no ads, no analytics and no server that stores your data. The app talks to Bluesky directly from your device. Your sign-in, drafts and history stay on the device; what you save, mute or block is kept in your Bluesky account, so it is the same in the official app.

A few features ask another service, only when you use them: [KLIPY](https://klipy.com) for GIF search, [plc.directory](https://plc.directory) for *Network identity*, and Google Fonts for some of the text styles.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000 and sign in with your Bluesky handle and an [app password](https://bsky.app/settings/app-passwords). Nothing else has to be set up.

**Install it as an app.** Published on an `https://` address, SkyReels can be installed from the browser: *Install app* on Android and computers, *Share → Add to Home Screen* on an iPhone.

**Android package.** In your own copy of the repository, run **Actions → Android APK** and download `SkyReels-apk` when it finishes. To build it on your computer, see the [documentation](DOCUMENTATION.md#17-android-capacitor).

## Where it stands

SkyReels is in **beta (1.0)**: complete enough for every day, still being polished. For now:

- In the Android package you sign in with an app password; *Sign in with Bluesky* works on the web version.
- App passwords work for accounts hosted by Bluesky, not yet for those on independent servers.
- There is no iPhone package, only the web version.

## Under the hood

React 19 and TypeScript, built with Vite and Tailwind CSS. TanStack Query keeps the feeds cached and the likes instant, hls.js plays the videos, Capacitor makes the Android package, and Bluesky's own [`@atproto`](https://github.com/bluesky-social/atproto) libraries do the talking.

[`DOCUMENTATION.md`](DOCUMENTATION.md) explains how it is built, how to test it and how to publish it. [`docs/specs/`](docs/specs/) describes how each part looks and behaves; it is the place to start before changing anything.

## Credits

Fonts and flag drawings: see [their licenses](public/fonts/LICENSES.txt). Photos in these pictures: CC0, from [Wikimedia Commons](https://commons.wikimedia.org). The people and posts in them are invented.

SkyReels is an independent project, not made or endorsed by Bluesky.
