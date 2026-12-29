import type { User } from '../types';
import { BSKY_LABELER_DID } from '../services/preferences';
import type { IdentityChange } from '../services/identity';

/** Words and dates of the Network identity drawer (docs/specs/profile.md, *Network identity*). */

const DAY = 86_400_000;
/** The same rule as the profile card's "Joined". */
const NEW_ACCOUNT_DAYS = 30;
/** A handle changed this recently is worth a look. */
const RECENT_CHANGE_DAYS = 7;

const daysSince = (iso: string, now: number) => Math.max(0, Math.floor((now - Date.parse(iso)) / DAY));
export const isNewAccount = (iso: string | undefined, now = Date.now()) => !!iso && daysSince(iso, now) < NEW_ACCOUNT_DAYS;
export const isRecentChange = (iso: string | undefined, now = Date.now()) => !!iso && daysSince(iso, now) < RECENT_CHANGE_DAYS;

/** "Today", "Yesterday", "5 days ago"; from 30 days on, "Mar 2026". */
export const dayText = (iso: string, now = Date.now()) => {
    const days = daysSince(iso, now);
    if (days >= 30) return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
};

export const CHANGE_TEXT: Record<IdentityChange, string> = {
    'handle': 'Changed their handle',
    'own-domain': 'Started using a domain as handle',
    'no-domain': 'Stopped using a domain as handle',
    'to-independent': 'Moved to an independent server',
    'to-bluesky': 'Moved to Bluesky’s servers',
    'server': 'Moved to another server',
};

/** The labels that speak of who the account is; the rest (adult content…) are the feed's business. */
const IDENTITY_LABELS: Record<string, string> = {
    'impersonation': 'Impersonation', 'inauthentic': 'Inauthentic account', 'scam': 'Scam', 'spam': 'Spam',
    'misleading': 'Misleading', 'security': 'Security concerns',
};

/** What Bluesky's own moderation says of the account; other services' labels are left out. */
export const blueskyLabel = (labels: User['labels'], now = Date.now()): string | undefined => {
    const valid = labels?.filter((l) => l.src === BSKY_LABELER_DID && !l.neg && (!l.exp || Date.parse(l.exp) > now));
    return valid?.map((l) => IDENTITY_LABELS[l.val]).find(Boolean);
};

/** The start and the end, so both can be compared at a glance. */
export const shortDid = (did: string) => (did.length > 26 ? `${did.slice(0, 15)}…${did.slice(-6)}` : did);
