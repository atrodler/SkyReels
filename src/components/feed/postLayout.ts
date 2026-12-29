import { Post } from '../../types';

export const FOCUS_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** Going into full screen and back (600 until 2026-12-29, owner: it felt slow). */
export const FOCUS_MS = 420;
/** The box of a picture of this shape (width / height) in the phone's full screen: all of it, 12 px from the edges. */
export const fullBox = (shape: number, screen: { width: number; height: number }) => {
    const maxW = Math.max(0, screen.width - 24), maxH = Math.max(0, screen.height - 24);
    const w = Math.min(maxW, maxH * shape);
    return { w, h: w / shape };
};
/** A text post's shape in full screen, and a picture's or video's until its own is known. */
export const TEXT_SHAPE = 0.8, UNKNOWN_SHAPE = 9 / 16;
/** How long a thread's post takes to slide into place after the finger lets go. */
export const THREAD_SLIDE_MS = 300;
/** Big screens: that slide, and the post's box taking the next one's shape with it (`.post-morph`, src/index.css). */
export const STAGE_MOVE_MS = 340;
/** A text post's words end this far above the post's bottom (+ bottomOffset): the author line and its margins. */
export const TEXT_POST_BOTTOM = 76;
/** …and this much higher on my own post with its views under the author line. */
export const VIEWS_ROOM = 30;
/** …and this much higher for what goes between the author line and the words: the quoted post's card, a thin
 *  "gone" card or a chip, and the "@x reposted" line above the name (docs/specs/feed.md "Quotes"). */
export const quoteRoom = (p: Post) => {
    const q = p.quotedPost;
    const own = !!p.text?.trim() || !!q?.imageUrl || !!q?.videoUrl;
    const card = q ? (own ? 58 + (q.quotedPost || q.replyToDid ? 14 : 0) : 36)
        : p.quoteTarget ? (p.quoteTarget.kind === 'gone' ? 36 : 72) : 0;
    const chip = p.repostedBy && p.threadRoot ? 36 : 0;
    const above = p.repostedBy && (q || p.quoteTarget) ? 18 : 0;
    return card + chip + above;
};
/** A quote that adds nothing (no words, no media) of a post with only words: those words are the post. */
export const quotesWordsOnly = (p: Post) => !!p.quotedPost && !p.quoterHasOwnMedia && !p.text?.trim() && !p.quotedPost.imageUrl && !p.quotedPost.videoUrl;
