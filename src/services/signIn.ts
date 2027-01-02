import { useSyncExternalStore } from 'react';
import { accountOff } from './accountOff';
import { notify } from './notices';
import { isSignedOut } from './atp';
import { rememberSignInPlace } from '../utils/queryCache';
import { postAddress } from '../utils/address';
import type { Post } from '../types';

/**
 * The app without an account (owner 2027-01-02, docs/specs/signed-out.md): what needs one asks to sign in, with the drawer
 * `components/app/SignIn.tsx`. After signing in the app opens again where it was.
 */
export interface SignInAsk { title: string; text: string }

const ASKS = {
    like: { title: 'Sign in to like', text: 'The author sees your like, and your feeds learn what you enjoy.' },
    repost: { title: 'Sign in to repost', text: 'Share posts with the people who follow you on Bluesky.' },
    comment: { title: 'Sign in to comment', text: 'Your comment goes to Bluesky. You’ll come back to this same post.' },
    follow: { title: 'Sign in to follow', text: 'Follow people and lists, and see what they post in your own feed.' },
    save: { title: 'Sign in to save', text: 'Keep posts and feeds to come back to them whenever you want.' },
    post: { title: 'Sign in to post', text: 'Use your Bluesky account to post, write messages and have your own profile here.' },
    message: { title: 'Sign in to message', text: 'Write to people privately with your Bluesky account.' },
    profile: { title: 'Sign in to have a profile', text: 'Use your Bluesky account to post, write messages and have your own profile here.' },
    feeds: { title: 'Sign in to choose your feeds', text: 'Pin, save and put in order the feeds you like with your Bluesky account.' },
    moderate: { title: 'Sign in to choose what you see', text: 'Hide, mute, block and report with your Bluesky account.' },
    search: { title: 'Sign in to search posts', text: 'Bluesky only searches posts for people signed in.' },
    settings: { title: 'Sign in to change this', text: 'This setting is kept in your Bluesky account.' },
    any: { title: 'Sign in to SkyReels', text: 'Like, comment, follow people and see your own feeds.' },
} satisfies Record<string, SignInAsk>;
export type SignInReason = keyof typeof ASKS;

let asked: SignInAsk | null = null;
const listeners = new Set<() => void>();
const show = (ask: SignInAsk | null) => { asked = ask; listeners.forEach((tell) => tell()); };
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** The post it is for (signing in comes back to it) or the address to go to then, and whom a comment goes to. */
interface SignInAbout { post?: Post | null; place?: string; name?: string }

/** Opens the sign-in drawer. */
export const askToSignIn = (reason: SignInReason = 'any', about?: SignInAbout) => {
    rememberSignInPlace(about?.place ?? (about?.post ? postAddress(about.post) : location.pathname + location.search));
    show(reason === 'comment' && about?.name ? { ...ASKS.comment, text: `Your comment goes to ${about.name} on Bluesky. You’ll come back to this same post.` } : ASKS[reason]);
};
/** `signingIn`: closed to go on with it, so the place to come back to is kept. */
export const closeSignIn = (signingIn = false) => { if (!asked) return; if (!signingIn) rememberSignInPlace(null); show(null); };
export const useSignInAsk = () => useSyncExternalStore(subscribe, () => asked);

/** Before anything that needs an account: true when there is one (or it is still being resumed); without one it asks for it. */
export const requireAccount = (reason: SignInReason, about?: SignInAbout): boolean => {
    const off = accountOff();
    if (off && reason !== 'any' && reason !== 'profile') { notify(`Your account is ${off}`, 'CircleAlert'); return false; }
    if (!isSignedOut()) return true;
    askToSignIn(reason, about);
    return false;
};

/** What is turned off without an account looks like this (a tap on it asks to sign in). */
export const OFF_CLASS = 'opacity-[.33]';
