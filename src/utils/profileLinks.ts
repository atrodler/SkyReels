import type { ProfileLink } from '../types';

/**
 * Bluesky's profile links (owner 2026-12-20, docs/specs/profile.md "Profile links"): how one is named and whether it
 * is a payment page (Bluesky shows those as green buttons; SkyReels does the same).
 */

/** The address without https:// and www., e.g. "ko-fi.com/kainight". */
export const linkShortUrl = (url: string) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
/** Its site, e.g. "ko-fi.com". */
const linkDomain = (url: string) => linkShortUrl(url).split(/[/?#]/)[0].toLowerCase();
/** What a link is called: its title, else its site (as Bluesky does). */
export const linkLabel = (l: Pick<ProfileLink, 'url' | 'title'>) => l.title?.trim() || linkDomain(l.url);

/** Sites for supporting someone (tips, memberships, donations). */
const PAYMENT_SITES = ['patreon.com', 'ko-fi.com', 'buymeacoffee.com', 'liberapay.com', 'opencollective.com', 'paypal.me', 'cash.app', 'venmo.com', 'gofundme.com', 'fanbox.cc', 'boosty.to', 'thanks.dev', 'polar.sh', 'donate.stripe.com', 'buy.stripe.com'];
export const isPaymentLink = (url: string) => {
    const d = linkDomain(url);
    if (PAYMENT_SITES.some((s) => d === s || d.endsWith(`.${s}`))) return true;
    // GitHub Sponsors and PayPal donation pages.
    const short = linkShortUrl(url).toLowerCase();
    return short.startsWith('github.com/sponsors/') || /^(www\.)?paypal\.com\/(donate|paypalme)/.test(short);
};
