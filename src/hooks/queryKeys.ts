// Base key strings for prefix-matching in cancelQueries / invalidateQueries.
// Exported so utility functions outside hooks/ can reference them without
// importing the full useQueries module (which would pull in React hooks).
export const KEY_TIMELINE = 'timeline';
export const KEY_AUTHOR_FEED = 'authorFeed';
export const KEY_LIKED_POSTS = 'likedPosts';
