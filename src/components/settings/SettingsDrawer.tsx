import { SheetGrip } from '../shared/SheetGrip';
import { avatarOr } from '../../utils/defaultAvatar';
import React, { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { notify } from '../../services/notices';
import { useQuery } from '@tanstack/react-query';
import type { BskyPreferences, AppBskyActorDefs } from '@atproto/api';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSideMode } from '../../utils/sideMode';
import { canNotify, setSystemNotices, useSystemNotices } from '../../services/systemNotices';
import { hasPhoneAlerts, setPhoneAlerts, usePhoneAlertsOn } from '../../services/phoneAlerts';
import { useDesktop } from '../../utils/desktop';
import SideModeButton from '../shared/SideModeButton';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackState } from '../../hooks/useBackState';
import { Icons } from '../../constants';
import { agent, currentHandle, isSignedOut, logout, sessionAccess } from '../../services/atp';
import { askToSignIn } from '../../services/signIn';
import { NeedsAccount } from '../shared/NeedsAccount';
import { canDo } from '../../services/accountAccess';
import { fetchHiddenFromAlgorithms, setHiddenFromAlgorithms } from '../../services/account';
import {
    BSKY_ACCOUNT, HandlePage, EmailPage, PasswordPage, AppPasswordsPage, DeactivatePage, DeleteAccountPage, ChatDataPage,
} from './SettingsAccountPages';
import { useStoreSetters, useUIState, type AppSettings } from '../../store/useAppStore';
import { useAppData } from '../../store/appContext';
import { version } from '../../../package.json';
import { picturesOf, type RawEmbed, type RawPostRecord } from '../../services/mappers';
import { SettingRow, Section, SectionTitle, countOf, Note, REPLY_AUDIENCE_OPTIONS, type Option, type SettingItem } from './SettingsParts';
import {
    type SaveFn, LabelersPage, MutedAccountsPage, BlockedAccountsPage, ModerationListsPage, SubscriptionsPage,
    PUSH_ROWS, PUSH_CHAT_ROWS, PushPage, InterestsPage, LanguagesPage, TextScalePage, TextFontPage, TextBackgroundSection, BirthdayPage, TwoFactorPage,
} from './SettingsPages';
import { textFontFor } from '../../utils/textFonts';
import { languageName, type DeviceSettings, type TextPostStyle, type TextPostAlign, type TextPostSize, type TextPostSpacing } from '../../utils/deviceSettings';
import {
    usePreferencesQuery, usePreferencesMutation,
    useNotificationPreferencesQuery, useNotificationPreferenceMutation,
    useChatDeclarationQuery, useChatDeclarationMutation,
    useChatNotificationPreferencesQuery, useChatNotificationPreferenceMutation, useChatPushMutation,
    useSettingQuery, useSettingMutation, preferenceKeys, useViewCountPrefs, useShowViewCountsMutation,
} from '../../hooks/usePreferences';
import { loadPart } from '../../utils/newVersion';
import {
    CONTENT_LABELS, type LabelVisibility, type ThreadSort, type HomeFeedPrefs, type ReplyAudience, type ChatAudience,
    setAdultContentEnabled, setContentLabelPref, addMutedWord, removeMutedWord, unhidePost,
    setVerificationHideBadges, setThreadSort, setHomeFeedPrefs, setPostInteractionDefaults,
    replyAudienceFromRules, quotesAllowed,
    type SubscriptionAudience, fetchActivityDeclaration, saveActivityDeclaration,
    fetchHiddenFromLoggedOut, setHiddenFromLoggedOut, setHideRepliesByLikeCount, toggleHideLiveEvents, exportRepository,
} from '../../services/preferences';

/** Its code comes when the page is opened, and it asks for nothing before (owner 2026-12-31). */
const NetworkPage = lazy(() => loadPart(() => import('./NetworkPage')));

interface SettingsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    /** This app's own settings (e.g. hideTextOnly). */
    settings: AppSettings;
    /** This app's own settings and actions: hideTextOnly, editProfile, manageFeeds. */
    onUpdateSetting: (id: string, value?: unknown) => void;
}

/** What Settings' first page lists (design "A", owner 2026-12-31): each opens its own page, with its rows in small groups. */
interface SettingCategory { id: Category; title: string; icon: string; description: string; groups: { title: string; icon?: string; items: SettingItem[] }[] }
type Category = 'account' | 'feeds' | 'display' | 'notifications' | 'privacy' | 'moderation';
/** How they are put together on the first page. */
const CATEGORY_CARDS: Category[][] = [['account'], ['feeds', 'display', 'notifications'], ['privacy', 'moderation']];

type Page = 'main' | Category | 'labels' | 'labelers' | 'mutedWords' | 'hiddenPosts' | 'mutedAccounts' | 'blockedAccounts' | 'modLists' | 'subscriptions' | 'push' | 'inApp' | 'interests' | 'languages' | 'textScale' | 'textPosts' | 'textFont' | 'birthday' | 'twoFactor' | 'appState' | 'network'
    | 'handle' | 'email' | 'password' | 'appPasswords' | 'deactivate' | 'deleteAccount' | 'chatData';
/** Big screens' header buttons, like the Library's. */
const ROUND = 'no-drag w-9 h-9 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 active:scale-90 transition-all';
const PAGE_TITLES: Record<Page, string> = {
    main: 'Settings',
    account: 'Account',
    feeds: 'Feeds',
    display: 'Display',
    notifications: 'Notifications',
    privacy: 'Privacy',
    moderation: 'Moderation',
    labels: 'Content Filters',
    mutedWords: 'Muted Words & Tags',
    hiddenPosts: 'Hidden Posts',
    labelers: 'Moderation Services',
    mutedAccounts: 'Muted Accounts',
    blockedAccounts: 'Blocked Accounts',
    modLists: 'Moderation Lists',
    subscriptions: 'Post Subscriptions',
    push: 'Push Notifications',
    interests: 'Interests',
    languages: 'Languages',
    inApp: 'In-app Notifications',
    textScale: 'App Text Size',
    textPosts: 'Text Posts Style',
    textFont: 'Text Font',
    birthday: 'Birthday',
    twoFactor: 'Two-Factor Authentication',
    appState: 'About This App',
    network: 'Network Status',
    handle: 'Change Handle',
    email: 'Email',
    password: 'Change Password',
    appPasswords: 'App Passwords',
    deactivate: 'Deactivate Account',
    deleteAccount: 'Delete Account',
    chatData: 'Chat Data',
};

const isCategory = (page: Page) => (CATEGORY_CARDS.flat() as Page[]).includes(page);
/** Where the arrow at the top goes back to; not here: the first page. */
const PARENTS: Partial<Record<Page, Page>> = {
    handle: 'account', email: 'account', birthday: 'account', password: 'account', twoFactor: 'account', appPasswords: 'account', chatData: 'account', deactivate: 'account', deleteAccount: 'account',
    interests: 'feeds',
    textScale: 'display', textPosts: 'display', textFont: 'textPosts', languages: 'display',
    inApp: 'notifications', push: 'notifications', subscriptions: 'notifications',
    labels: 'moderation', labelers: 'moderation', mutedWords: 'moderation', hiddenPosts: 'moderation', mutedAccounts: 'moderation', blockedAccounts: 'moderation', modLists: 'moderation',
};
/** What works without an account (docs/specs/signed-out.md): the rows kept on this device and their pages. */
const WITHOUT_ACCOUNT = new Set(['category.feeds', 'category.display', 'hideTextOnly', 'textScale', 'textPosts', 'languages', 'autoplay', 'haptics', 'network', 'appState']);
const PAGES_WITHOUT_ACCOUNT: Page[] = ['main', 'feeds', 'display', 'textScale', 'textPosts', 'textFont', 'languages', 'network', 'appState'];
/** From the category down to the page. */
const pathOf = (page: Page): Page[] => { const up = PARENTS[page]; return up ? [...pathOf(up), page] : page === 'main' ? [] : [page]; };

const BSKY_SETTINGS = 'https://bsky.app/settings';
const BSKY_CHAT_SETTINGS = 'https://bsky.app/messages/settings';

const chatAudienceOptions = (does: string): Option[] => [
    { value: 'all', label: 'Everyone', short: 'Everyone', icon: 'Globe', caption: `Anyone on Bluesky can ${does}.` },
    { value: 'following', label: 'People I follow', short: 'Following', icon: 'UserCheck', caption: `Only people you follow can ${does}.` },
    { value: 'none', label: 'No one', short: 'No one', icon: 'Ban', caption: `Nobody can ${does}.` },
];
const THREAD_SORT_OPTIONS: (Option & { value: ThreadSort })[] = [
    { value: 'hotness', label: 'Hot', short: 'Hot', icon: 'Flame', caption: 'Popular and recent replies first.' },
    { value: 'oldest', label: 'Oldest', short: 'Oldest', icon: 'History', caption: 'Replies in the order they were written.' },
    { value: 'newest', label: 'Newest', short: 'Newest', icon: 'Clock', caption: 'The latest replies first.' },
    { value: 'most-likes', label: 'Most liked', short: 'Most liked', icon: 'Heart', caption: 'Replies with the most likes first.' },
    { value: 'random', label: 'Random', short: 'Random', icon: 'Shuffle', caption: 'Replies in a different order each time.' },
];

/** Text-only posts in the full post view (owner 2026-12-15, docs/specs/feed.md): each style is a font with its own background. */
const TEXT_STYLE_OPTIONS: Option[] = [
    { value: 'sans', label: 'Sans', short: 'Sans', icon: 'Type' },
    { value: 'serif', label: 'Serif', short: 'Serif', icon: 'Quote' },
    { value: 'mono', label: 'Mono', short: 'Mono', icon: 'CodeXml' },
];
const TEXT_SIZE_OPTIONS: Option[] = [
    { value: 'fill', label: 'Fill', short: 'Fill', icon: 'text' },
    { value: 'large', label: 'Large', short: 'Large', icon: 'text' },
    { value: 'medium', label: 'Medium', short: 'Medium', icon: 'text' },
    { value: 'small', label: 'Small', short: 'Small', icon: 'text' },
];
const TEXT_SPACING_OPTIONS: Option[] = [
    { value: 'tight', label: 'Tight', short: 'Tight', icon: 'text' },
    { value: 'normal', label: 'Normal', short: 'Normal', icon: 'text' },
    { value: 'relaxed', label: 'Relaxed', short: 'Relaxed', icon: 'text' },
    { value: 'loose', label: 'Loose', short: 'Loose', icon: 'text' },
];
const TEXT_ALIGN_OPTIONS: Option[] = [
    { value: 'left', label: 'Left', short: 'Left', icon: 'TextAlignStart' },
    { value: 'center', label: 'Centred', short: 'Centred', icon: 'TextAlignCenter' },
    { value: 'right', label: 'Right', short: 'Right', icon: 'TextAlignEnd' },
    { value: 'justify', label: 'Justified', short: 'Justified', icon: 'TextAlignJustify' },
];

/** Bluesky's notification categories. `include` ones can be limited to
 *  people you follow; the others are simply on or off. */
const NOTIFICATION_ROWS: { key: string; label: string; icon: string; include: boolean }[] = [
    { key: 'like', label: 'Likes', icon: 'Heart', include: true },
    { key: 'follow', label: 'New Followers', icon: 'UserPlus', include: true },
    { key: 'reply', label: 'Replies', icon: 'MessageSquare', include: true },
    { key: 'mention', label: 'Mentions', icon: 'AtSign', include: true },
    { key: 'quote', label: 'Quotes', icon: 'Quote', include: true },
    { key: 'repost', label: 'Reposts', icon: 'Repeat', include: true },
    { key: 'likeViaRepost', label: 'Likes of Your Reposts', icon: 'Heart', include: true },
    { key: 'repostViaRepost', label: 'Reposts of Your Reposts', icon: 'Repeat', include: true },
    { key: 'subscribedPost', label: 'Posts From Subscriptions', icon: 'BellRing', include: false },
    { key: 'starterpackJoined', label: 'Starter Pack Joins', icon: 'Package', include: false },
    { key: 'verified', label: 'Verified', icon: 'ShieldCheck', include: false },
    { key: 'unverified', label: 'Verification Removed', icon: 'ShieldAlert', include: false },
];
const NOTIFY_INCLUDE_OPTIONS: Option[] = [
    { value: 'all', label: 'Everyone', short: 'Everyone', icon: 'Globe', caption: 'You are notified about everyone.' },
    { value: 'follows', label: 'People I follow', short: 'Following', icon: 'UserCheck', caption: 'Only about people you follow.' },
    { value: 'off', label: 'Off', short: 'Off', icon: 'BellOff', caption: 'No notifications of this kind.' },
];
const NOTIFY_ONOFF_OPTIONS: Option[] = [
    { value: 'on', label: 'On', short: 'On', icon: 'Bell', caption: 'You are notified about these.' },
    { value: 'off', label: 'Off', short: 'Off', icon: 'BellOff', caption: 'No notifications of this kind.' },
];

/** Chat alerts (chat service): from everyone or people you follow, or off. */
const CHAT_NOTIFY_OPTIONS: Option[] = [
    { value: 'all', label: 'Everyone', short: 'Everyone', icon: 'Globe', caption: 'You are alerted about messages from anyone.' },
    { value: 'follows', label: 'People I follow', short: 'Following', icon: 'UserCheck', caption: 'Only about messages from people you follow.' },
    { value: 'off', label: 'Off', short: 'Off', icon: 'BellOff', caption: 'No alerts for these messages.' },
];
/** Chat alerts in Bluesky's notification settings: everyone or accepted chats only. */
const CHAT_ACCEPTED_OPTIONS: Option[] = [
    { value: 'all', label: 'Everyone', short: 'Everyone', icon: 'Globe', caption: 'Alerts for every chat, including requests.' },
    { value: 'accepted', label: 'Accepted chats', short: 'Accepted', icon: 'MessageCircle', caption: 'Only alerts for chats you have accepted.' },
    { value: 'off', label: 'Off', short: 'Off', icon: 'BellOff', caption: 'No chat alerts.' },
];
const SUBSCRIBE_OPTIONS: (Option & { value: SubscriptionAudience })[] = [
    { value: 'followers', label: 'Followers', short: 'Followers', icon: 'Users', caption: 'Your followers can get notified when you post.' },
    { value: 'mutuals', label: 'Mutuals', short: 'Mutuals', icon: 'ArrowLeftRight', caption: 'Only people you follow back can get notified.' },
    { value: 'none', label: 'No one', short: 'No one', icon: 'Ban', caption: 'Nobody can get notified when you post.' },
];
const REPLY_LIKES_OPTIONS: Option[] = [
    { value: '0', label: 'All replies', short: 'All', icon: 'text', caption: 'Replies are shown whatever their likes.' },
    { value: '2', label: '2 likes or more', short: '2+', icon: 'text', caption: 'Hides replies with fewer than 2 likes.' },
    { value: '5', label: '5 likes or more', short: '5+', icon: 'text', caption: 'Hides replies with fewer than 5 likes.' },
    { value: '10', label: '10 likes or more', short: '10+', icon: 'text', caption: 'Hides replies with fewer than 10 likes.' },
    { value: '25', label: '25 likes or more', short: '25+', icon: 'text', caption: 'Hides replies with fewer than 25 likes.' },
];

const LABEL_CHOICES: { value: LabelVisibility; label: string }[] = [
    { value: 'ignore', label: 'Show' },
    { value: 'warn', label: 'Warn' },
    { value: 'hide', label: 'Hide' },
];

// -- Rows ------------------------------------------------------------------

// -- Subpages --------------------------------------------------------------

const LabelsPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn }> = ({ prefs, save }) => {
    const adult = !!prefs?.moderationPrefs.adultContentEnabled;
    const labels = prefs?.moderationPrefs.labels ?? {};
    const setLabel = (id: string, visibility: LabelVisibility) => save(
        () => setContentLabelPref(id, visibility),
        p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, labels: { ...p.moderationPrefs.labels, [id]: visibility } } }),
    );
    return (
        <>
            <Section title="Adult Content" icon="Eye">
                <SettingRow
                    isLast expanded={false} onExpand={() => {}}
                    item={{
                        id: 'adult', label: 'Enable Adult Content', icon: 'Eye', kind: 'toggle', value: adult, loading: !prefs,
                        description: 'Lets you choose to see the adult labels below',
                        onSelect: (on: boolean) => save(() => setAdultContentEnabled(on), p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, adultContentEnabled: on } })),
                    }}
                />
            </Section>
            <Section title="Labels" icon="Filter">
                {CONTENT_LABELS.map((label, idx) => {
                    const locked = label.adult && !adult;
                    const current = locked ? 'hide' : (labels[label.id] ?? 'warn');
                    return (
                        <div key={label.id} className={`px-3.5 py-2.5 ${idx < CONTENT_LABELS.length - 1 ? 'border-b border-white/5' : ''}`}>
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-[12.5px] font-bold text-gray-200 leading-tight">{label.title}</div>
                                    <div className="text-[10px] text-gray-500 leading-tight mt-0.5">{locked ? 'Turn on adult content to change' : label.description}</div>
                                </div>
                                <div role="radiogroup" aria-label={label.title} className={`flex bg-white/5 border border-white/10 rounded-full p-0.5 flex-shrink-0 ${locked ? 'opacity-40' : ''}`}>
                                    {LABEL_CHOICES.map(choice => (
                                        <button
                                            key={choice.value}
                                            role="radio"
                                            aria-checked={current === choice.value}
                                            disabled={locked || !prefs}
                                            onClick={() => current !== choice.value && setLabel(label.id, choice.value)}
                                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors ${current === choice.value ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}
                                        >
                                            {choice.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </Section>
            <Note>"Warn" covers the post with a notice you can tap through; "Hide" removes it from your feeds. These settings are shared with every Bluesky app.</Note>
        </>
    );
};

const MUTE_DURATIONS = [
    { hours: 0, label: 'Forever', short: 'Forever' },
    { hours: 24, label: '24 hours', short: '24h' },
    { hours: 24 * 7, label: '7 days', short: '7d' },
    { hours: 24 * 30, label: '30 days', short: '30d' },
];

const MutedWordsPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn }> = ({ prefs, save }) => {
    const [draft, setDraft] = useState('');
    const [onlyTags, setOnlyTags] = useState(false);
    const [duration, setDuration] = useState(0);
    const [excludeFollowing, setExcludeFollowing] = useState(false);
    const words = prefs?.moderationPrefs.mutedWords ?? [];

    const add = () => {
        const value = draft.trim().replace(/^#/, '');
        if (!value) return;
        const word: AppBskyActorDefs.MutedWord = {
            value, targets: onlyTags ? ['tag'] : ['content', 'tag'], actorTarget: excludeFollowing ? 'exclude-following' : 'all',
            ...(duration ? { expiresAt: new Date(Date.now() + duration * 3600_000).toISOString() } : {}),
        };
        setDraft('');
        save(() => addMutedWord(word), p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, mutedWords: [...p.moderationPrefs.mutedWords.filter(w => w.value !== value), word] } }));
    };
    const remove = (word: AppBskyActorDefs.MutedWord) => save(
        () => removeMutedWord(word),
        p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, mutedWords: p.moderationPrefs.mutedWords.filter(w => w !== word && (word.id ? w.id !== word.id : w.value !== word.value)) } }),
    );

    return (
        <>
            <div className="flex flex-col gap-2 no-drag">
                <div className="flex gap-2">
                    <input
                        type="text"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') add(); }}
                        placeholder="Word, phrase or #tag"
                        aria-label="Word to mute"
                        className="flex-1 min-w-0 bg-white/5 border border-white/5 focus:border-white/15 text-[13px] font-medium text-white placeholder-gray-600 rounded-xl px-3.5 py-2.5 outline-none"
                    />
                    <button onClick={add} disabled={!draft.trim() || !prefs} className="px-4 rounded-xl bg-white text-black text-[12px] font-black disabled:opacity-30 active:scale-95 transition-all">Mute</button>
                </div>
            </div>
            {/* Options for the next word: same rows as the rest of Settings. */}
            <Section title="Options" icon="SlidersHorizontal">
                <SettingRow
                    isLast={false} expanded={false} onExpand={() => {}}
                    item={{ id: 'onlyTags', label: 'Only in #tags', description: 'Not in the text of posts', icon: 'Hash', kind: 'toggle', value: onlyTags, onSelect: setOnlyTags }}
                />
                <SettingRow
                    isLast={false} expanded={false} onExpand={() => {}}
                    item={{ id: 'excludeFollowing', label: 'Not from people I follow', description: 'Their posts are never hidden', icon: 'UserCheck', kind: 'toggle', value: excludeFollowing, onSelect: setExcludeFollowing }}
                />
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-7 h-7 rounded-[10px] flex items-center justify-center flex-shrink-0 border shadow-sm bg-white/5 border-white/5 text-gray-400">
                            <Icons.Clock size={15} strokeWidth={2} />
                        </div>
                        <span className="text-[12.5px] font-bold text-gray-200 leading-tight tracking-tight">Mute for</span>
                    </div>
                    <div role="radiogroup" aria-label="Mute for" className="no-drag flex bg-white/5 border border-white/10 rounded-full p-0.5 flex-shrink-0">
                        {MUTE_DURATIONS.map(d => (
                            <button
                                key={d.hours} role="radio" aria-checked={duration === d.hours} aria-label={d.label} onClick={() => setDuration(d.hours)}
                                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors ${duration === d.hours ? 'bg-white text-black' : 'text-gray-400 [@media(hover:hover)]:hover:text-white'}`}
                            >{d.short}</button>
                        ))}
                    </div>
                </div>
            </Section>
            <Section title={`Your list (${words.length})`} icon="VolumeX">
                {words.length === 0 ? (
                    <div className="px-3.5 py-5 text-center text-[11px] text-gray-500">{prefs ? 'You haven\'t muted any words or tags yet.' : 'Loading…'}</div>
                ) : words.map((word, idx) => (
                    <div key={word.id ?? word.value} className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${idx < words.length - 1 ? 'border-b border-white/5' : ''}`}>
                        <div className="min-w-0">
                            <div className="text-[12.5px] font-bold text-gray-200 truncate">{word.targets.includes('content') ? word.value : `#${word.value}`}</div>
                            <div className="text-[10px] text-gray-500">{word.targets.includes('content') ? 'Text & tags' : 'Tags only'}{word.expiresAt ? ` · until ${new Date(word.expiresAt).toLocaleDateString()}` : ''}{word.actorTarget === 'exclude-following' ? ' · not from people you follow' : ''}</div>
                        </div>
                        <button onClick={() => remove(word)} aria-label={`Unmute ${word.value}`} className="w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white flex-shrink-0">
                            <Icons.X size={13} strokeWidth={2.5} />
                        </button>
                    </div>
                ))}
            </Section>
            <Note>Posts with these words are removed from your feeds. Shared with every Bluesky app.</Note>
        </>
    );
};

const HIDDEN_PAGE_SIZE = 25; // getPosts takes at most 25 posts per call

/** Reads posts in groups of 25; a failed group is left out (its rows still show, without a preview). */
const fetchPostPreviews = async (uris: string[]) => {
    const groups: string[][] = [];
    for (let i = 0; i < uris.length; i += HIDDEN_PAGE_SIZE) groups.push(uris.slice(i, i + HIDDEN_PAGE_SIZE));
    const results = await Promise.all(groups.map(g => agent.getPosts({ uris: g }).then(r => r.data.posts).catch(() => [])));
    return results.flat();
};

const HiddenPostsPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn }> = ({ prefs, save }) => {
    const uris = prefs?.moderationPrefs.hiddenPosts ?? [];
    const [shown, setShown] = useState(HIDDEN_PAGE_SIZE);
    // Newest first.
    const visible = useMemo(() => [...uris].reverse().slice(0, shown), [uris, shown]);
    const { data: posts, isLoading } = useQuery({
        queryKey: ['hiddenPostsPreview', agent.did, visible.join(',')],
        queryFn: () => fetchPostPreviews(visible),
        enabled: visible.length > 0,
        staleTime: 5 * 60_000,
        placeholderData: (previous) => previous,
        retry: 1,
    });
    const byUri = new Map((posts ?? []).map((p) => [p.uri, p]));
    const unhide = (uri: string) => save(
        () => unhidePost(uri),
        p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, hiddenPosts: p.moderationPrefs.hiddenPosts.filter(u => u !== uri) } }),
    );

    return (
        <>
            <Section title={countOf(uris.length, 'post')} icon="EyeOff">
                {uris.length === 0 ? (
                    <div className="px-3.5 py-5 text-center text-[11px] text-gray-500">{prefs ? 'No hidden posts. Use "Hide" in a post\'s menu.' : 'Loading…'}</div>
                ) : visible.map((uri, idx) => {
                    const post = byUri.get(uri);
                    const embed = post?.embed as RawEmbed | undefined;
                    const thumb = picturesOf(embed)?.[0]?.thumb ?? embed?.thumbnail ?? picturesOf(embed?.media)?.[0]?.thumb ?? embed?.media?.thumbnail;
                    const text = (post?.record as RawPostRecord | undefined)?.text;
                    return (
                        <div key={uri} className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${idx < visible.length - 1 ? 'border-b border-white/5' : ''}`}>
                            <div className="flex items-center gap-3 min-w-0">
                                {post?.author?.avatar ? (
                                    <img src={avatarOr(post.author.avatar)} alt="" className="w-8 h-8 rounded-full object-cover bg-white/5 flex-shrink-0" />
                                ) : (
                                    <div className="w-8 h-8 rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 flex-shrink-0"><Icons.EyeOff size={13} /></div>
                                )}
                                <div className="min-w-0">
                                    <div className="text-[12px] font-bold text-gray-200 truncate">
                                        {post ? (post.author.displayName || post.author.handle) : (isLoading ? 'Loading…' : 'Post not available')}
                                    </div>
                                    <div className="text-[10.5px] text-gray-500 truncate">
                                        {post ? (text || (thumb ? 'Photo or video' : 'Post')) : (isLoading ? '' : 'Deleted, or from an account you can\'t see')}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                {thumb && <img src={thumb} alt="" className="w-9 h-9 rounded-md object-cover bg-white/5" />}
                                <button onClick={() => unhide(uri)} aria-label="Unhide" className="px-3 py-1 rounded-full bg-white/5 border border-white/10 [@media(hover:hover)]:hover:bg-white/10 active:bg-white/10 text-[11px] font-bold text-gray-200">Unhide</button>
                            </div>
                        </div>
                    );
                })}
            </Section>
            {uris.length > visible.length && (
                <button onClick={() => setShown(n => n + HIDDEN_PAGE_SIZE)} className="mx-auto px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-bold text-gray-300">
                    Show more ({uris.length - visible.length})
                </button>
            )}
            <Note>Hidden posts are removed from your feeds in every Bluesky app. Unhide brings them back.</Note>
        </>
    );
};

/** How many times a second the app is being drawn on this screen, counted for a second at a time. */
const DrawingSpeed: React.FC = () => {
    const [perSecond, setPerSecond] = useState(0);
    useEffect(() => {
        let frames = 0, since = performance.now(), id = requestAnimationFrame(function count(now) {
            frames++;
            if (now - since >= 1000) { setPerSecond(Math.round(frames * 1000 / (now - since))); frames = 0; since = now; }
            id = requestAnimationFrame(count);
        });
        return () => cancelAnimationFrame(id);
    }, []);
    const engine = navigator.userAgent.match(/Chrome\/(\d+)/)?.[1];
    return (
        <div data-drawing-speed className="flex-shrink-0 flex items-center justify-between px-3 h-10 bg-white/5 border border-white/5 rounded-xl text-[12px]">
            <span className="text-gray-400">Drawing speed{engine ? ` · Chrome ${engine}` : ''}</span>
            <span className="font-bold text-white">{perSecond ? `${perSecond} fps` : '…'}</span>
        </div>
    );
};

/** The version; a tap copies it, for a report. */
const AppVersion: React.FC = () => {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard?.writeText(`SkyReels ${version}\nAT Protocol Federated`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    return (
        <button data-app-version onClick={copy} aria-label="Copy the version" className="flex-shrink-0 flex items-center justify-between px-3 h-10 bg-white/5 border border-white/5 rounded-xl text-[12px] [@media(hover:hover)]:hover:bg-white/10 active:bg-white/10 transition-colors">
            <span className="text-gray-400">SkyReels</span>
            <span className={`font-bold ${copied ? 'text-green-400' : 'text-white'}`}>{copied ? 'Copied' : version}</span>
        </button>
    );
};

const AppStatePage: React.FC<{ prefs?: BskyPreferences }> = ({ prefs }) => (
    <>
        <AppVersion />
        <DrawingSpeed />
        {!isSignedOut() && <><SectionTitle title="Stored preferences" icon="Database" className="flex-shrink-0 px-2 pt-[3px] -mb-1" />
        <pre className="no-drag flex-shrink-0 text-[10px] leading-relaxed text-gray-300 bg-white/5 border border-white/5 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-all select-text">
            {prefs ? JSON.stringify(prefs, null, 2) : 'Loading…'}
        </pre>
        <Note>Your account preferences exactly as Bluesky stores them (read-only). Useful for troubleshooting.</Note></>}
    </>
);

// -- Drawer ----------------------------------------------------------------


/** After a text post option changes, Settings reopens on that page (owner 2026-12-15),
 *  until the user goes back to the main list. */
let resumeTextPage: 'textPosts' | 'textFont' | null = null;

const SettingsDrawer: React.FC<SettingsDrawerProps> = ({ isOpen, onClose, settings, onUpdateSetting }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const { setSettingsPage } = useStoreSetters();
    const { settingsPage, isCommentDrawerOpen } = useUIState();
    const { currentUserProfile } = useAppData();
    const noAccount = isSignedOut();
    const page = (settingsPage in PAGE_TITLES && (!noAccount || PAGES_WITHOUT_ACCOUNT.includes(settingsPage as Page)) ? settingsPage : 'main') as Page;
    /** What a big window opens on. */
    const first: Category = noAccount ? 'display' : 'account';

    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            // Changed a text post option last time: open straight on that page again.
            if (resumeTextPage) setSettingsPage(resumeTextPage);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => {
                setIsRendered(false);
                setSettingsPage('main');
                setSearchQuery('');
                setExpandedId(null);
                scrollTops.current = {};
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen, setSettingsPage]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    const desktop = useDesktop();
    const side = useSideMode('settings');
    useSheetDrag(drawerRef, isRendered && !side, onClose);

    // The floating window of a big screen: the categories stay at the left and what they hold is at the right (Network Status takes it all).
    const isWide = desktop && !side && page !== 'network';
    // Each page is one step back; a category of the floating window isn't (its list never leaves).
    useBackState<string>('settingsPage', {
        kind: 'overlay', key: isOpen ? pathOf(page).filter((p) => !(isWide && isCategory(p))).join('|') : '', value: page,
        restore: (p) => { if (p !== 'textPosts' && p !== 'textFont') resumeTextPage = null; setSettingsPage(p ?? 'main'); },
    });
    // While remembered, the text post page followed is the one to reopen.
    useEffect(() => {
        if (resumeTextPage && (page === 'textPosts' || page === 'textFont')) resumeTextPage = page;
    }, [page]);
    // A page opens at its top; coming back to the one before, it is where you left it.
    const scrollTops = useRef<Partial<Record<Page, number>>>({});
    const pageBefore = useRef<Page>('main');
    useLayoutEffect(() => {
        const cameBack = pathOf(pageBefore.current).slice(0, -1).includes(page) || page === 'main';
        pageBefore.current = page;
        if (scrollRef.current) scrollRef.current.scrollTop = cameBack ? scrollTops.current[page] ?? 0 : 0;
    }, [page]);
    // Also on a tap: the page can change before the browser says that the list had moved, and it came back at its top.
    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => { scrollTops.current[page] = e.currentTarget.scrollTop; };

    const { data: prefs } = usePreferencesQuery(isRendered);
    const systemNotices = useSystemNotices();
    const phoneAlerts = usePhoneAlertsOn();
    const { data: notificationPrefs } = useNotificationPreferencesQuery(isRendered);
    const { data: chatDeclaration } = useChatDeclarationQuery(isRendered);
    const preferencesMutation = usePreferencesMutation();
    const notificationMutation = useNotificationPreferenceMutation();
    const chatDeclarationMutation = useChatDeclarationMutation();
    const { data: chatNotificationPrefs } = useChatNotificationPreferencesQuery(isRendered);
    const chatNotificationMutation = useChatNotificationPreferenceMutation();
    const chatPushMutation = useChatPushMutation();
    const { data: subscribeAudience } = useSettingQuery(preferenceKeys.activityDeclaration(), fetchActivityDeclaration, isRendered);
    const subscribeMutation = useSettingMutation<SubscriptionAudience, SubscriptionAudience>(preferenceKeys.activityDeclaration, saveActivityDeclaration, (_c, v) => v);
    const { data: hiddenFromLoggedOut } = useSettingQuery(preferenceKeys.hiddenFromLoggedOut(), fetchHiddenFromLoggedOut, isRendered);
    const loggedOutMutation = useSettingMutation<boolean, boolean>(preferenceKeys.hiddenFromLoggedOut, setHiddenFromLoggedOut, (_c, v) => v);
    const { data: hiddenFromAlgorithms } = useSettingQuery(preferenceKeys.hiddenFromAlgorithms(), fetchHiddenFromAlgorithms, isRendered);
    const { data: viewCounts } = useViewCountPrefs(isRendered);
    const viewCountsMutation = useShowViewCountsMutation();
    const algorithmsMutation = useSettingMutation<boolean, boolean>(preferenceKeys.hiddenFromAlgorithms, setHiddenFromAlgorithms, (_c, v) => v);
    // What this session may do with the account (main password, app password, Sign in with Bluesky).
    const access = isRendered ? sessionAccess() : 'appPassword';
    const can = (action: Parameters<typeof canDo>[1]) => canDo(access, action);
    const [isExporting, setIsExporting] = useState(false);

    const showToast = (message: string) => notify(message);
    const onSaveError = () => showToast('Couldn\'t save. Check your connection and try again.');

    const save: SaveFn = (run, optimistic) => preferencesMutation.mutate({ run, optimistic }, { onError: onSaveError });

    const updateDevice = (changes: Partial<DeviceSettings>) => onUpdateSetting('device', changes);
    const updateText = (changes: Partial<DeviceSettings>) => {
        if (page === 'textPosts' || page === 'textFont') resumeTextPage = page;
        updateDevice(changes);
    };
    const query = searchQuery.trim().toLowerCase();
    // The header's back arrow: one level up (the font list is inside Text Posts).
    const goUp = () => {
        if (page === 'textFont') { setSettingsPage('textPosts'); return; }
        resumeTextPage = null;
        // A page found with the search goes back to what was found.
        setSettingsPage(query ? 'main' : PARENTS[page] ?? 'main');
    };
    const textStyle = settings.textStyle ?? 'sans';
    // Text Posts page: every choice open (owner 2026-12-15); the font opens its own list.
    const textPostItems: SettingItem[] = [
        { id: 'textStyle', label: 'Style', icon: 'Type', kind: 'choice', alwaysOpen: true, description: 'The kind of letters', options: TEXT_STYLE_OPTIONS, value: textStyle, onSelect: (v: string) => updateText({ textStyle: v as TextPostStyle }) },
        { id: 'textFont', label: 'Text Font', icon: 'CaseSensitive', kind: 'page', description: textFontFor(textStyle, settings.textFonts?.[textStyle]).family, onSelect: () => setSettingsPage('textFont') },
        { id: 'textSize', label: 'Text Size', icon: 'ALargeSmall', kind: 'choice', alwaysOpen: true, description: 'Fill uses all the space', options: TEXT_SIZE_OPTIONS, value: settings.textSize ?? 'fill', onSelect: (v: string) => updateText({ textSize: v as TextPostSize }) },
        { id: 'textAlign', label: 'Text Alignment', icon: 'TextAlignStart', kind: 'choice', alwaysOpen: true, description: 'Where lines line up', options: TEXT_ALIGN_OPTIONS, value: settings.textAlign ?? 'left', onSelect: (v: string) => updateText({ textAlign: v as TextPostAlign }) },
        { id: 'textLineSpacing', label: 'Line Spacing', icon: 'UnfoldVertical', kind: 'choice', alwaysOpen: true, description: 'Space between lines', options: TEXT_SPACING_OPTIONS, value: settings.textLineSpacing ?? 'normal', onSelect: (v: string) => updateText({ textLineSpacing: v as TextPostSpacing }) },
    ];

    const handleExport = async () => {
        if (isExporting) return;
        setIsExporting(true);
        showToast('Preparing your data…');
        try {
            const blob = await exportRepository();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `bluesky-${currentHandle() ?? 'account'}-${new Date().toISOString().slice(0, 10)}.car`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
            showToast('Download started');
        } catch {
            showToast('Couldn\'t export. Try again later.');
        } finally {
            setIsExporting(false);
        }
    };

    const { categories, more, inAppItems } = useMemo(() => {
        const loading = !prefs;
        const moderation = prefs?.moderationPrefs;
        const home: Partial<HomeFeedPrefs> = prefs?.feedViewPrefs?.home ?? {};
        const interaction = prefs?.postInteractionSettings;
        const homeToggle = (key: keyof HomeFeedPrefs, label: string, icon: string, description: string): SettingItem => ({
            id: `home.${key}`, label, icon, description, kind: 'toggle', value: !!home[key], loading,
            onSelect: (on: boolean) => save(
                () => setHomeFeedPrefs({ [key]: on }),
                p => ({ ...p, feedViewPrefs: { ...p.feedViewPrefs, home: { ...p.feedViewPrefs.home, [key]: on } } }),
            ),
        });
        const labelSummary = moderation ? (() => {
            const setting = (l: typeof CONTENT_LABELS[number]) => (l.adult && !moderation.adultContentEnabled) ? 'hide' : (moderation.labels[l.id] ?? 'warn');
            const hidden = CONTENT_LABELS.filter(l => setting(l) === 'hide').length;
            const warned = CONTENT_LABELS.filter(l => setting(l) === 'warn').length;
            return [hidden && `${hidden} hidden`, warned && `${warned} with warning`].filter(Boolean).join(' · ') || 'Everything shown';
        })() : undefined;
        const notify = (row: typeof NOTIFICATION_ROWS[number]): SettingItem => {
            const pref = notificationPrefs?.[row.key];
            const value = !pref ? undefined : pref.list === false ? 'off' : row.include ? (pref.include === 'follows' ? 'follows' : 'all') : 'on';
            return {
                id: `notify.${row.key}`, label: row.label, icon: row.icon, kind: 'choice', value, loading: !notificationPrefs,
                options: row.include ? NOTIFY_INCLUDE_OPTIONS : NOTIFY_ONOFF_OPTIONS,
                onSelect: (choice: string) => {
                    const next = { ...pref, list: choice !== 'off', ...(row.include && choice !== 'off' ? { include: choice } : {}) };
                    notificationMutation.mutate({ [row.key]: next }, { onError: onSaveError });
                },
            };
        };
        const chatChoice = (key: 'allowIncoming' | 'allowGroupInvites', label: string, icon: string, description: string, does: string): SettingItem => ({
            id: `chat.${key}`, label, icon, description, keywords: 'allow dms from group chat invites', kind: 'choice', options: chatAudienceOptions(does),
            value: chatDeclaration?.[key], loading: !chatDeclaration,
            onSelect: (value: ChatAudience) => chatDeclarationMutation.mutate({ [key]: value }, { onError: onSaveError }),
        });

        const chatNotify = (key: 'chat' | 'chatRequest', label: string, description: string): SettingItem => {
            const pref = chatNotificationPrefs?.[key];
            return {
                elsewhere: can('chat') ? undefined : BSKY_CHAT_SETTINGS,
                id: `chatNotify.${key}`, label, icon: key === 'chat' ? 'MessageCircle' : 'Inbox', description, kind: 'choice', options: CHAT_NOTIFY_OPTIONS,
                value: !pref ? undefined : pref.push === false ? 'off' : (pref.include === 'follows' ? 'follows' : 'all'), loading: !chatNotificationPrefs,
                onSelect: (choice: string) => chatNotificationMutation.mutate(
                    { key, value: choice === 'off' ? { include: pref?.include ?? 'all', push: false } : { include: choice, push: true } },
                    { onError: onSaveError },
                ),
            };
        };
        const chatAlerts: SettingItem = (() => {
            const pref = notificationPrefs?.chat;
            return {
                id: 'notify.chat', label: 'Chat Alerts', icon: 'MessageSquareDashed', description: 'In Bluesky\'s notification settings', kind: 'choice', options: CHAT_ACCEPTED_OPTIONS,
                value: !pref ? undefined : pref.push === false ? 'off' : (pref.include === 'accepted' ? 'accepted' : 'all'), loading: !notificationPrefs,
                onSelect: (choice: string) => notificationMutation.mutate(
                    { chat: choice === 'off' ? { include: pref?.include ?? 'all', push: false } : { include: choice, push: true } },
                    { onError: onSaveError },
                ),
            };
        })();
        const homePrefs = prefs?.feedViewPrefs?.home;
        const toggleLive = () => save(toggleHideLiveEvents, p => ({ ...p, liveEventPreferences: { ...p.liveEventPreferences, hideAllFeeds: !p.liveEventPreferences?.hideAllFeeds } }));
        const languagesSummary = (settings.contentLanguages?.length ? settings.contentLanguages.map(languageName).join(', ') : 'All languages')
            + (settings.postLanguage ? ` · posts in ${languageName(settings.postLanguage)}` : '');

        // Every kind of notification, on a page of its own (owner 2026-12-20): Settings → In-app Notifications.
        const inAppItems: SettingItem[] = [
            ...NOTIFICATION_ROWS.map(notify),
            chatNotify('chat', 'New Messages', 'Chat alerts'),
            chatNotify('chatRequest', 'Message Requests', 'Chats from people you don\'t talk to yet'),
            chatAlerts,
        ];
        // Its switch shows or hides every kind in the notifications list at once (Bluesky's "In-app" for each kind).
        const inAppOn = NOTIFICATION_ROWS.some((row) => notificationPrefs?.[row.key]?.list !== false);
        const inApp: SettingItem = {
            id: 'inApp', label: 'In-app Notifications', icon: 'Bell', kind: 'page', loading: !notificationPrefs,
            description: inAppOn ? 'Likes, replies, follows, messages…' : 'Off: nothing shows in the bell',
            onSelect: () => setSettingsPage('inApp'),
            toggle: {
                value: inAppOn,
                onToggle: (on: boolean) => notificationMutation.mutate(
                    Object.fromEntries(NOTIFICATION_ROWS.map((row) => [row.key, { ...notificationPrefs?.[row.key], list: on }])),
                    { onError: onSaveError },
                ),
            },
        };

        // The same for the phone's alerts (owner 2027-01-01).
        const pushOn = PUSH_ROWS.some((row) => notificationPrefs?.[row.key]?.push) || PUSH_CHAT_ROWS.some((row) => chatNotificationPrefs?.[row.key]?.push);
        const push: SettingItem = {
            id: 'push', label: 'Push Notifications', icon: 'Smartphone', kind: 'page', loading: !notificationPrefs,
            description: pushOn || !notificationPrefs ? 'Phone alerts, per kind' : 'Off: no alerts on your phone',
            onSelect: () => setSettingsPage('push'),
            toggle: {
                value: pushOn,
                onToggle: (on: boolean) => {
                    notificationMutation.mutate(Object.fromEntries(PUSH_ROWS.map((row) => [row.key, { ...notificationPrefs?.[row.key], push: on }])), { onError: onSaveError });
                    if (chatNotificationPrefs && can('chat')) chatPushMutation.mutate(on, { onError: onSaveError });
                },
            },
        };

        const categories: SettingCategory[] = [
            {
                id: 'account', title: 'Account', icon: 'CircleUserRound', description: 'Handle, email, password, your data', groups: [
                    { title: 'You', icon: 'CircleUserRound', items: [
                        { id: 'editProfile', label: 'Edit Profile', icon: 'Edit3', kind: 'page', description: 'Name, bio, picture and banner', onSelect: () => onUpdateSetting('editProfile', true) },
                        { id: 'handle', label: 'Change Handle', icon: 'AtSign', kind: 'page', description: currentHandle() ? `@${currentHandle()}` : undefined, elsewhere: can('handle') ? undefined : BSKY_ACCOUNT, onSelect: () => setSettingsPage('handle') },
                        { id: 'email', label: 'Email', icon: 'Mail', kind: 'page', description: 'Confirm or change it', elsewhere: can('emailConfirm') ? undefined : BSKY_ACCOUNT, onSelect: () => setSettingsPage('email') },
                        { id: 'birthday', label: 'Birthday', icon: 'Cake', kind: 'page', description: prefs?.birthDate && !isNaN(new Date(prefs.birthDate).getTime()) ? new Date(prefs.birthDate).toLocaleDateString(undefined, { timeZone: 'UTC' }) : 'Only you can see it', onSelect: () => setSettingsPage('birthday') },
                    ] },
                    { title: 'Signing in', icon: 'KeyRound', items: [
                        { id: 'password', label: 'Change Password', icon: 'Key', kind: 'page', description: 'With a code sent to your email', onSelect: () => setSettingsPage('password') },
                        { id: 'twoFactor', label: 'Two-Factor Authentication', icon: 'KeyRound', kind: 'page', description: 'Email code when you sign in', elsewhere: can('twoFactor') ? undefined : BSKY_ACCOUNT, onSelect: () => setSettingsPage('twoFactor') },
                        { id: 'appPasswords', label: 'App Passwords', icon: 'Lock', kind: 'page', description: 'Passwords for other apps', elsewhere: can('appPasswords') ? undefined : `${BSKY_SETTINGS}/app-passwords`, onSelect: () => setSettingsPage('appPasswords') },
                    ] },
                    { title: 'Your data', icon: 'Database', items: [
                        { id: 'export', label: 'Export My Data', icon: 'Download', kind: 'action', description: 'All your posts, likes and follows (.car file)', loading: isExporting, onSelect: handleExport },
                        { id: 'chatData', label: 'Chat Data', icon: 'MessagesSquare', kind: 'page', description: 'Export or delete your chats', elsewhere: can('chat') ? undefined : BSKY_CHAT_SETTINGS, onSelect: () => setSettingsPage('chatData') },
                    ] },
                    { title: 'Leaving', icon: 'LogOut', items: [
                        { id: 'deactivate', label: 'Deactivate Account', icon: 'UserMinus', kind: 'page', danger: true, description: 'Hide everything until you come back', elsewhere: can('deactivate') ? undefined : BSKY_ACCOUNT, onSelect: () => setSettingsPage('deactivate') },
                        { id: 'delete', label: 'Delete Account', icon: 'Trash2', kind: 'page', danger: true, description: 'For good, with a code by email', elsewhere: can('delete') ? undefined : BSKY_ACCOUNT, onSelect: () => setSettingsPage('deleteAccount') },
                    ] },
                ],
            },
            {
                id: 'feeds', title: 'Feeds', icon: 'Rows3', description: 'Replies, reposts, quotes, interests', groups: [
                    { title: 'Following feed', icon: 'Users', items: [
                        homeToggle('hideReplies', 'Hide Replies', 'MessageSquare', 'Following feed'),
                        homeToggle('hideRepliesByUnfollowed', 'Only Replies to People I Follow', 'UserX', 'Following feed'),
                        {
                            id: 'replyLikes', label: 'Hide Replies With Few Likes', icon: 'Heart', kind: 'choice', description: 'Following feed', options: REPLY_LIKES_OPTIONS, loading,
                            value: String(homePrefs?.hideRepliesByLikeCount ?? 0),
                            onSelect: (v: string) => {
                                const count = Number(v);
                                save(() => setHideRepliesByLikeCount(count), p => ({ ...p, feedViewPrefs: { ...p.feedViewPrefs, home: { ...p.feedViewPrefs.home, hideRepliesByLikeCount: count } } }));
                            },
                        },
                        homeToggle('hideReposts', 'Hide Reposts', 'Repeat', 'Following feed'),
                        homeToggle('hideQuotePosts', 'Hide Quote Posts', 'Quote', 'Following feed'),
                    ] },
                    { title: 'Every feed', icon: 'Rss', items: [
                        { id: 'hideTextOnly', label: 'Hide Text-Only Posts', icon: 'Type', kind: 'toggle', value: !!settings.hideTextOnly, description: 'Only photos and videos in the feed', onSelect: (on: boolean) => onUpdateSetting('hideTextOnly', on) },
                        { id: 'hideLive', label: 'Hide Live Events', icon: 'Radio', kind: 'toggle', description: 'Live event banners in Bluesky apps', value: !!prefs?.liveEventPreferences?.hideAllFeeds, loading, onSelect: toggleLive },
                        { id: 'interests', label: 'Interests', icon: 'Sparkles', kind: 'page', description: prefs?.interests?.tags?.length ? `${prefs.interests.tags.length} selected` : 'Topics for suggestions', onSelect: () => setSettingsPage('interests') },
                        { id: 'manageFeeds', label: 'Manage Saved Feeds', icon: 'List', kind: 'page', onSelect: () => onUpdateSetting('manageFeeds', true) },
                    ] },
                ],
            },
            {
                id: 'display', title: 'Display', icon: 'Palette', description: 'Text size, videos, languages', groups: [
                    { title: 'Text', icon: 'Type', items: [
                        { id: 'textScale', label: 'App Text Size', icon: 'ALargeSmall', kind: 'page', description: `${settings.textScale ?? 100} % of the normal size`, onSelect: () => setSettingsPage('textScale') },
                        { id: 'textPosts', label: 'Text Posts Style', icon: 'Type', kind: 'page', description: `${TEXT_STYLE_OPTIONS.find(o => o.value === (settings.textStyle ?? 'sans'))?.label} · ${textFontFor(settings.textStyle ?? 'sans', settings.textFonts?.[settings.textStyle ?? 'sans']).family}`, onSelect: () => setSettingsPage('textPosts') },
                        { id: 'languages', label: 'Languages', icon: 'Languages', kind: 'page', description: languagesSummary, onSelect: () => setSettingsPage('languages') },
                    ] },
                    { title: 'Posts', icon: 'Image', items: [
                        { id: 'autoplay', label: 'Autoplay Videos', icon: 'CirclePlay', kind: 'toggle', description: 'Off: tap a video to play it', value: settings.autoplayVideos !== false, onSelect: (on: boolean) => updateDevice({ autoplayVideos: on }) },
                        {
                            id: 'threadSort', label: 'Reply Order', icon: 'ArrowDown', kind: 'choice', options: THREAD_SORT_OPTIONS, loading,
                            value: prefs?.threadViewPrefs?.sort ?? 'hotness', description: 'In the comments of a post',
                            onSelect: (sort: ThreadSort) => save(() => setThreadSort(sort), p => ({ ...p, threadViewPrefs: { ...p.threadViewPrefs, sort } })),
                        },
                        {
                            id: 'showViews', label: 'Views on My Posts', icon: 'Eye', kind: 'toggle', description: 'An estimate from Bluesky only you can see', value: !!viewCounts?.show, loading: !viewCounts,
                            onSelect: (on: boolean) => viewCountsMutation.mutate(on, { onError: onSaveError }),
                        },
                        {
                            id: 'hideBadges', label: 'Hide Verification Badges', icon: 'ShieldCheck', kind: 'toggle', value: !!prefs?.verificationPrefs?.hideBadges, loading,
                            onSelect: (on: boolean) => save(() => setVerificationHideBadges(on), p => ({ ...p, verificationPrefs: { ...p.verificationPrefs, hideBadges: on } })),
                        },
                        { id: 'haptics', label: 'Haptic Feedback', icon: 'Vibrate', kind: 'toggle', description: 'Vibration on likes and long presses (Android)', value: settings.haptics !== false, onSelect: (on: boolean) => updateDevice({ haptics: on }) },
                    ] },
                ],
            },
            {
                id: 'notifications', title: 'Notifications', icon: 'Bell', description: 'In the app, on your phone', groups: [
                    { title: '', items: [
                        inApp,
                        // Big screens, while the app is open in another tab or behind (owner 2026-12-27).
                        ...(desktop && canNotify() ? [{
                            id: 'systemNotices', label: 'System Notices', icon: 'Monitor', kind: 'toggle' as const, value: systemNotices, description: 'From your computer, while SkyReels is open in the background',
                            onSelect: (on: unknown) => { void setSystemNotices(!!on).then((ok) => { if (!ok) showToast('Your browser blocks notices from this page'); }); },
                        }] : []),
                        // The Android app, also with it closed (owner 2027-01-02).
                        ...(hasPhoneAlerts ? [{
                            id: 'phoneAlerts', label: 'Alerts on This Phone', icon: 'Bell', kind: 'toggle' as const, value: phoneAlerts, keywords: 'background closed push', description: 'Also with SkyReels closed. Looks every 15 minutes or more',
                            onSelect: (on: unknown) => { void setPhoneAlerts(!!on).then((ok) => { if (!ok) showToast('Allow notifications for SkyReels in your phone\'s settings'); }).catch(onSaveError); },
                        }] : []),
                        push,
                        { id: 'subscriptions', label: 'Post Subscriptions', icon: 'BellRing', kind: 'page', description: 'Accounts whose posts notify you', onSelect: () => setSettingsPage('subscriptions') },
                    ] },
                ],
            },
            {
                id: 'privacy', title: 'Privacy', icon: 'Lock', description: 'Who can reply, write to you, see you', groups: [
                    { title: 'Who can reach you', icon: 'MessageCircle', items: [
                        {
                            id: 'replyAudience', label: 'Reply to Your Posts', keywords: 'who can reply new posts', icon: 'MessageSquare', kind: 'choice', description: 'Default for your new posts', loading,
                            options: REPLY_AUDIENCE_OPTIONS, value: replyAudienceFromRules(interaction?.threadgateAllowRules),
                            onSelect: (value: ReplyAudience) => interaction !== undefined || prefs ? save(
                                () => setPostInteractionDefaults(interaction ?? {}, { replies: value }),
                                p => ({ ...p, postInteractionSettings: { ...p.postInteractionSettings, threadgateAllowRules: (value === 'everybody' ? undefined : value === 'nobody' ? [] : [{ $type: `app.bsky.feed.threadgate#${value === 'followers' ? 'followerRule' : value === 'following' ? 'followingRule' : 'mentionRule'}` }]) } }),
                            ) : undefined,
                        },
                        {
                            id: 'allowQuotes', label: 'Quote Your Posts', keywords: 'allow quote posts new posts', icon: 'Quote', kind: 'toggle', description: 'Default for your new posts', loading,
                            value: quotesAllowed(interaction?.postgateEmbeddingRules),
                            onSelect: (on: boolean) => save(
                                () => setPostInteractionDefaults(interaction ?? {}, { allowQuotes: on }),
                                p => ({ ...p, postInteractionSettings: { ...p.postInteractionSettings, postgateEmbeddingRules: (on ? [] : [{ $type: 'app.bsky.feed.postgate#disableRule' }]) } }),
                            ),
                        },
                        chatChoice('allowIncoming', 'Send You Messages', 'Mail', 'Who can start a chat with you', 'start a chat with you'),
                        chatChoice('allowGroupInvites', 'Add You to Groups', 'Users', 'Who can add you to group chats', 'add you to group chats'),
                        {
                            id: 'allowSubscriptions', label: 'Subscribe to Your Posts', keywords: 'who can subscribe', icon: 'BellRing', kind: 'choice', description: 'To be notified when you post', options: SUBSCRIBE_OPTIONS,
                            value: subscribeAudience, loading: !subscribeAudience,
                            onSelect: (value: SubscriptionAudience) => subscribeMutation.mutate(value, { onError: onSaveError }),
                        },
                    ] },
                    { title: 'Who can see you', icon: 'Eye', items: [
                        {
                            id: 'loggedOut', label: 'Hide From Logged-out Visitors', icon: 'EyeOff', kind: 'toggle', description: 'Asks apps and sites not to show your profile', value: !!hiddenFromLoggedOut, loading: hiddenFromLoggedOut === undefined,
                            onSelect: (on: boolean) => loggedOutMutation.mutate(on, { onError: onSaveError }),
                        },
                        {
                            id: 'hideFromAlgorithms', label: 'Hide From Algorithmic Feeds', icon: 'Sparkles', kind: 'toggle', description: 'Asks feeds and suggestions not to pick your posts', value: !!hiddenFromAlgorithms, loading: hiddenFromAlgorithms === undefined,
                            onSelect: (on: boolean) => algorithmsMutation.mutate(on, { onError: onSaveError }),
                        },
                    ] },
                ],
            },
            {
                id: 'moderation', title: 'Moderation', icon: 'ShieldCheck', description: 'Filters, muted, blocked', groups: [
                    { title: 'What you see', icon: 'Eye', items: [
                        { id: 'labels', label: 'Content Filters', icon: 'Filter', kind: 'page', description: labelSummary ?? 'Show, warn or hide labelled posts', onSelect: () => setSettingsPage('labels') },
                        { id: 'labelers', label: 'Moderation Services', icon: 'ShieldCheck', kind: 'page', description: moderation ? `${moderation.labelers.filter(l => l.did !== 'did:plc:ar7c4by46qjdydhdevvrndac').length + 1} in use` : 'Who labels posts for you', onSelect: () => setSettingsPage('labelers') },
                        { id: 'mutedWords', label: 'Muted Words & Tags', icon: 'VolumeX', kind: 'page', description: moderation ? `${moderation.mutedWords.length} muted` : undefined, onSelect: () => setSettingsPage('mutedWords') },
                        { id: 'hiddenPosts', label: 'Hidden Posts', icon: 'EyeOff', kind: 'page', description: moderation ? `${moderation.hiddenPosts.length} hidden` : undefined, onSelect: () => setSettingsPage('hiddenPosts') },
                    ] },
                    { title: 'People', icon: 'Users', items: [
                        { id: 'mutedAccounts', label: 'Muted Accounts', icon: 'VolumeX', kind: 'page', description: 'Accounts you muted', onSelect: () => setSettingsPage('mutedAccounts') },
                        { id: 'blockedAccounts', label: 'Blocked Accounts', icon: 'UserX', kind: 'page', description: 'Accounts you blocked', onSelect: () => setSettingsPage('blockedAccounts') },
                        { id: 'modLists', label: 'Moderation Lists', icon: 'ListX', kind: 'page', description: 'Lists you mute or block', onSelect: () => setSettingsPage('modLists') },
                    ] },
                ],
            },
        ];
        // On their own at the end of the list.
        const more: SettingItem[] = [
            { id: 'network', label: 'Network Status', icon: 'Activity', kind: 'page', description: 'The last 24 hours, services and servers', onSelect: () => setSettingsPage('network') },
            { id: 'appState', label: 'About This App', keywords: 'internal app state', icon: 'Info', kind: 'page', description: 'Version and stored data', onSelect: () => setSettingsPage('appState') },
        ];
        return { categories, more, inAppItems };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prefs, notificationPrefs, chatDeclaration, chatNotificationPrefs, subscribeAudience, hiddenFromLoggedOut, hiddenFromAlgorithms, viewCounts, isExporting, settings, access, systemNotices, phoneAlerts]);

    /** What a search finds, in every category at once; the kinds of notification live on their own page and are found too. */
    const found = useMemo(() => {
        if (!query) return [];
        const matches = (text?: string) => !!text?.toLowerCase().includes(query);
        return [
            ...categories.map(({ title, icon, groups }) => ({ title, icon, items: groups.flatMap((g) => matches(g.title) ? g.items.map((item) => ({ item, all: true })) : g.items.map((item) => ({ item, all: false }))) })),
            { title: 'In-app Notifications', icon: 'BellRing', items: inAppItems.map((item) => ({ item, all: false })) },
            { title: 'More', icon: 'Ellipsis', items: more.map((item) => ({ item, all: false })) },
        ].map(({ title, icon, items }) => ({
            title, icon, items: items.filter(({ item, all }) => all || matches(title) || matches(item.label) || matches(item.description) || matches(item.keywords)).map(({ item }) => item),
        })).filter((section) => section.items.length > 0);
    }, [categories, more, inAppItems, query]);

    if (!isRendered) return null;

    const showsFound = !!query && (page === 'main' || isCategory(page));
    /** The category in sight: the one opened, or the first one of a big window. */
    const category = showsFound ? undefined : (pathOf(page)[0] ?? (isWide ? first : undefined));
    const shownCategory = categories.find((c) => c.id === (page === 'main' && isWide ? first : page));
    const backLabel = `Back to ${query ? 'settings' : PARENTS[page] ? PAGE_TITLES[PARENTS[page]] : 'settings'}`;
    const pageName = showsFound ? 'Found' : shownCategory?.title ?? PAGE_TITLES[page];
    /** Big window: a page inside a category, or one found with the search. */
    const goesBack = !showsFound && (!!PARENTS[page] || (page === 'appState' && !!query));
    /** What the header says: the page's name; on the big window, what is chosen at the left isn't said again. */
    const headerTitle = isWide && !goesBack ? PAGE_TITLES.main : PAGE_TITLES[page];
    const canGoUp = isWide ? goesBack : page !== 'main';
    /** The first page on a phone or as a column: the search stays between the header and the list. */
    const searchOnTop = page === 'main' && !isWide;
    const openPage = (next: Page) => { setSearchQuery(''); setExpandedId(null); if (next !== page) setSettingsPage(next); };
    const list = (items: SettingItem[], under = '') => (
        <div className="bg-white/5 rounded-xl overflow-hidden border border-white/5 shadow-sm">
            {items.map((item, i) => {
                const isOff = noAccount && !WITHOUT_ACCOUNT.has(item.id);
                const shown = { ...item, description: item.description === under ? undefined : item.description, ...(isOff ? { loading: false, elsewhere: undefined } : {}) };
                const row = <SettingRow key={item.id} item={shown} isLast={i === items.length - 1} expanded={expandedId === item.id} onExpand={setExpandedId} />;
                return isOff ? <NeedsAccount key={item.id} reason="settings">{row}</NeedsAccount> : row;
            })}
        </div>
    );

    const search = (
        <div className="relative group no-drag">
            <Icons.Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-white transition-colors" />
            <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                    setSearchQuery(e.target.value);
                    // Big window: from inside a page, what is found takes its place.
                    if (e.target.value.trim() && !isCategory(page)) setSettingsPage(PARENTS[page] ? pathOf(page)[0] : 'main');
                }}
                placeholder="Search preferences..."
                className="w-full bg-white/5 border border-white/5 focus:border-white/15 text-[13px] font-medium text-white placeholder-gray-600 rounded-xl pl-9 pr-8 py-2.5 outline-none transition-all focus:bg-white/10"
            />
            {searchQuery && (
                <button
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-white p-0.5 rounded-full hover:bg-white/10 transition-colors"
                >
                    <Icons.X size={12} strokeWidth={3} />
                </button>
            )}
        </div>
    );
    /** Settings' first page: me, the categories, and what is on its own. */
    const home = (
        <>
            {noAccount && (
                <button data-settings-me onClick={() => askToSignIn()} className="flex-shrink-0 w-full flex items-center gap-3 px-3.5 py-3 text-left rounded-xl bg-white/5 border border-white/5 [@media(hover:hover)]:hover:bg-white/10 active:bg-white/10 transition-colors">
                    <span className="w-11 h-11 flex-shrink-0 rounded-full bg-white/[0.08] flex items-center justify-center text-white"><Icons.LogIn size={19} /></span>
                    <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-black text-white leading-tight">Sign in</span>
                        <span className="block text-[11.5px] text-zinc-400 leading-tight mt-0.5">or create an account</span>
                    </span>
                    <Icons.ChevronRight size={14} strokeWidth={2.5} className="flex-shrink-0 text-gray-600" />
                </button>
            )}
            {currentUserProfile && (
                <button data-settings-me onClick={() => onUpdateSetting('editProfile', true)} aria-label="Edit your profile" className="flex-shrink-0 w-full flex items-center gap-3 px-3.5 py-3 text-left rounded-xl bg-white/5 border border-white/5 [@media(hover:hover)]:hover:bg-white/10 active:bg-white/10 transition-colors">
                    <img src={avatarOr(currentUserProfile.avatarUrl)} alt="" className="w-11 h-11 flex-shrink-0 rounded-full object-cover bg-white/5" />
                    <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-black text-white leading-tight truncate">{currentUserProfile.displayName || currentUserProfile.handle}</span>
                        <span className="block text-[11px] text-gray-500 leading-tight truncate mt-0.5">@{currentHandle() ?? currentUserProfile.handle}</span>
                    </span>
                    <Icons.ChevronRight size={14} strokeWidth={2.5} className="flex-shrink-0 text-gray-600" />
                </button>
            )}
            {CATEGORY_CARDS.map((ids) => (
                <div key={ids[0]} className="flex-shrink-0">
                    {list(categories.filter((c) => ids.includes(c.id)).map(({ id, title, icon, description }) => (
                        { id: `category.${id}`, label: title, icon, description, kind: 'page', current: category === id, onSelect: () => openPage(id) }
                    )))}
                </div>
            ))}
            <div className="flex-shrink-0">{list(more.map((item) => ({ ...item, current: item.id === 'appState' && page === 'appState' })))}</div>
            {!noAccount && <button
                onClick={() => logout()}
                className="flex-shrink-0 w-full mt-1 py-2.5 rounded-xl bg-red-500/5 border border-red-500/10 text-red-500 font-bold text-xs flex items-center justify-center gap-2 hover:bg-red-500/10 active:scale-[0.98] transition-all group"
            >
                <Icons.LogOut size={14} className="group-hover:translate-x-0.5 transition-transform" />
                Log Out
            </button>}
        </>
    );

    return (
        // Opened from a reply's menu ("Mute words & tags"): above the comments drawer (z-[250]); on a big screen they are a column, under every drawer.
        <div data-side-panel={side ? 'settings' : undefined} className={`sheet-place absolute inset-0 ${isCommentDrawerOpen && !desktop ? 'z-[280]' : 'z-[160]'} flex items-end justify-center pointer-events-none`}>
            <div
                data-sheet-backdrop
                className={`absolute inset-0 bg-black/70 backdrop-blur-md pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* The same size on every page (owner 2027-01-02). */}
            <div
                ref={drawerRef}
                role={side ? 'region' : 'dialog'}
                data-side-sheet
                aria-label={isWide ? PAGE_TITLES.main : PAGE_TITLES[page]}
                className={`sheet w-full md:max-w-md ${side ? '' : 'desk:max-w-[940px]! desk:h-[calc(100dvh-32px)]! desk:max-h-[840px]'} bg-[#0a0a0a]/75 backdrop-blur-3xl saturate-150 rounded-t-[36px] pointer-events-auto border-t border-white/10 shadow-[0_-12px_60px_rgba(0,0,0,0.9)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col h-[calc(100dvh-70px-var(--sat))]`}
            >
                <SheetGrip className="desk:!hidden" />
                {/* As low as My feeds' everywhere (owner 2027-01-01); the search is under it, not in it. */}
                <div data-settings-header className="flex-shrink-0 px-4 z-20 border-b border-white/5">
                    {/* Equal sides, so the title is always centred; the same buttons as the other drawers (owner 2026-12-27; phones too since 2026-12-30). */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 h-[60px]">
                        <div className="flex items-center gap-1.5">
                            <SideModeButton id="settings" className="desk:w-9 desk:h-9" />
                            {canGoUp && <button onClick={goUp} aria-label={backLabel} title={backLabel} className={ROUND}><Icons.ChevronLeft size={18} /></button>}
                        </div>
                        <h2 className={`${side ? '' : 'desk:text-[18px]'} text-[15px] font-black text-white tracking-tight truncate`}>{headerTitle}</h2>
                        <button onClick={onClose} aria-label="Close" className={`${ROUND} justify-self-end`}><Icons.X size={17} /></button>
                    </div>
                </div>
                {searchOnTop && <div className="flex-shrink-0 px-3 pt-3">{search}</div>}

                <div className="flex-1 min-h-0 flex">
                {isWide && (
                    <div data-settings-categories className="w-[320px] flex-shrink-0 flex flex-col border-r border-white/5">
                        <div className="flex-shrink-0 px-3 pt-3">{search}</div>
                        <div className="flex-1 overflow-y-auto no-scrollbar m-3 mt-2 rounded-[18px] flex flex-col gap-[7px] [&_[data-setting]_button]:py-[7px]! [&_[data-settings-me]]:py-2!">{home}</div>
                    </div>
                )}
                <div data-settings-page role={isWide ? 'region' : undefined} aria-label={isWide ? pageName : undefined} className="flex-1 min-w-0 flex flex-col">
                <div ref={scrollRef} onScroll={handleScroll} onClickCapture={handleScroll} className={`flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2 pb-[calc(32px+var(--sab))] desk:pb-2 ${searchOnTop ? 'mx-3 mt-2 desk:mb-3 rounded-[18px]' : 'px-3 pt-3 desk:px-0 desk:pt-0 desk:m-3 desk:rounded-[18px]'}`}>
                    {page === 'labels' && <LabelsPage prefs={prefs} save={save} />}
                    {page === 'mutedWords' && <MutedWordsPage prefs={prefs} save={save} />}
                    {page === 'hiddenPosts' && <HiddenPostsPage prefs={prefs} save={save} />}
                    {page === 'appState' && <AppStatePage prefs={prefs} />}
                    {page === 'network' && isOpen && <Suspense fallback={null}><NetworkPage /></Suspense>}
                    {page === 'labelers' && <LabelersPage prefs={prefs} save={save} toast={showToast} />}
                    {page === 'mutedAccounts' && <MutedAccountsPage toast={showToast} />}
                    {page === 'blockedAccounts' && <BlockedAccountsPage toast={showToast} />}
                    {page === 'modLists' && <ModerationListsPage toast={showToast} />}
                    {page === 'subscriptions' && <SubscriptionsPage toast={showToast} />}
                    {page === 'push' && <PushPage toast={showToast} chatElsewhere={can('chat') ? undefined : BSKY_CHAT_SETTINGS} />}
                    {page === 'inApp' && (
                        <>
                            <Section>
                                {inAppItems.map((item, idx) => (
                                    <SettingRow key={item.id} item={item} isLast={idx === inAppItems.length - 1} expanded={expandedId === item.id} onExpand={setExpandedId} />
                                ))}
                            </Section>
                            <Note>What shows in the bell's list, for each kind. Stored on Bluesky, shared with its app.</Note>
                        </>
                    )}
                    {page === 'interests' && <InterestsPage prefs={prefs} save={save} />}
                    {page === 'languages' && <LanguagesPage settings={settings} onChange={updateDevice} />}
                    {page === 'textScale' && <TextScalePage settings={settings} onChange={updateDevice} />}
                    {page === 'textPosts' && (
                        <>
                            <Section title="Text" icon="Type">
                                {textPostItems.map((item, idx) => (
                                    <SettingRow key={item.id} item={item} isLast={idx === textPostItems.length - 1} expanded={item.kind === 'choice'} onExpand={() => {}} />
                                ))}
                            </Section>
                            <TextBackgroundSection settings={settings} onChange={updateText} />
                            <Note>How posts with only text look in your feeds. Stored on this device.</Note>
                        </>
                    )}
                    {page === 'textFont' && <TextFontPage settings={settings} onChange={updateText} />}
                    {page === 'birthday' && <BirthdayPage prefs={prefs} save={save} toast={showToast} />}
                    {page === 'twoFactor' && <TwoFactorPage toast={showToast} />}
                    {page === 'handle' && <HandlePage toast={showToast} />}
                    {page === 'email' && <EmailPage toast={showToast} canChange={can('emailChange')} />}
                    {page === 'password' && <PasswordPage toast={showToast} />}
                    {page === 'appPasswords' && <AppPasswordsPage toast={showToast} canCreate={can('createAppPassword')} />}
                    {page === 'deactivate' && <DeactivatePage toast={showToast} />}
                    {page === 'deleteAccount' && <DeleteAccountPage toast={showToast} />}
                    {page === 'chatData' && <ChatDataPage toast={showToast} />}

                    {page === 'main' && !isWide && !query && home}
                    {/* Edit Profile is the card with my name; a search finds it here. */}
                    {!showsFound && shownCategory?.groups.map(({ title, icon = 'List', items }) => (
                        <div key={title} className="flex-shrink-0">{title && <SectionTitle title={title} icon={icon} />}{list(items.filter((item) => item.id !== 'editProfile'), title)}</div>
                    ))}
                    {showsFound && found.map(({ title, icon, items }) => (
                        <div key={title} data-settings-found={title} className="flex-shrink-0">{title && <SectionTitle title={title} icon={icon} />}{list(items)}</div>
                    ))}
                    {showsFound && found.length === 0 && (
                        <div className="text-center py-20 text-gray-700">
                            <Icons.Search size={32} className="mx-auto mb-3 opacity-10" />
                            <p className="text-[10px] font-bold uppercase tracking-widest">No matching settings</p>
                        </div>
                    )}
                </div>
                </div>
                </div>

            </div>
        </div>
    );
};

export default SettingsDrawer;
