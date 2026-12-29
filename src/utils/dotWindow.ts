/** A counter pill's dots (components/feed/CounterPill.tsx): how many fit, and which ones show. px as drawn there. */
const DOT_STEP = 11, NUMBER = 22;

/** The room for the dots of each row in `width` px: [the thread's, the photos']. A row that needs less leaves it to the other. */
export const dotsThatFit = (width: number, posts: number, photos: number): [number, number] => {
    const rows = (posts ? 1 : 0) + (photos ? 1 : 0);
    const total = Math.max(rows, Math.floor((width - rows * NUMBER) / DOT_STEP) + rows);
    if (!posts || !photos) return [posts && Math.min(posts, total), photos && Math.min(photos, total)];
    if (posts + photos <= total) return [posts, photos];
    const forPosts = Math.min(posts, Math.max(Math.ceil(total / 2), total - photos));
    return [forPosts, Math.min(photos, Math.max(1, total - forPosts))];
};

/** The `size` dots around the one on screen: where they start, and whether more follow at each side. */
export const dotWindow = (count: number, index: number, size: number) => {
    const start = Math.max(0, Math.min(index - Math.floor(size / 2), count - size));
    return { start, end: Math.min(count, start + size), before: start > 0, after: start + size < count };
};
