/**
 * The text of a Follow button (owner 2026-12-16): someone who already follows me
 * gets "Follow back" instead of "Follow", everywhere in the app.
 */
export const followLabel = (following: boolean, person?: { viewer?: { followedBy?: string } } | null) =>
    following ? 'Following' : person?.viewer?.followedBy ? 'Follow back' : 'Follow';
