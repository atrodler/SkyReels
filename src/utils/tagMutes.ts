import type { AppBskyActorDefs } from '@atproto/api';

type MutedWord = AppBskyActorDefs.MutedWord;

/** My muted words that mute this hashtag now (Bluesky ignores the case; a mute with an end date may be over). */
export const tagMutes = (words: MutedWord[] | undefined, tag: string, now = Date.now()): MutedWord[] =>
    (words ?? []).filter((w) => w.targets.includes('tag')
        && w.value.replace(/^#/, '').toLowerCase() === tag.toLowerCase()
        && !(w.expiresAt && Date.parse(w.expiresAt) <= now));

/** A mute for this hashtag only: posts with the plain word still show. */
export const newTagMute = (tag: string): MutedWord => ({ value: tag, targets: ['tag'], actorTarget: 'all' });
