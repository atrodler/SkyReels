import { avatarOr } from '../../utils/defaultAvatar';
import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AppBskyActorDefs, AppBskyGraphDefs, BskyPreferences } from '@atproto/api';
import { Icons } from '../../constants';
import { SettingRow, Section, SectionTitle, countOf, Note, type SettingItem } from './SettingsParts';
import { preferenceKeys, useSettingQuery, useSettingMutation, useNotificationPreferencesQuery, useNotificationPreferenceMutation, useChatNotificationPreferencesQuery, useChatNotificationPreferenceMutation } from '../../hooks/usePreferences';
import {
    type LabelVisibility, INTEREST_TAGS, BSKY_LABELER_DID,
    fetchLabelers, findLabeler, addLabeler, removeLabeler, setLabelerLabelPref,
    fetchMutedAccounts, fetchBlockedAccounts, fetchMutedLists, fetchBlockedLists,
    unmuteAccount, unblockAccount, unmuteList, unblockList,
    fetchActivitySubscriptions, setActivitySubscription,
    setInterests, setBirthDate,
    fetchAccountStatus, requestEmailCode, setEmailTwoFactor, requestEmailConfirmation, confirmEmail, type AccountStatus,
} from '../../services/preferences';
import { hasPhoneAlerts } from '../../services/phoneAlerts';
import { LANGUAGES, TEXT_SCALE, type DeviceSettings, type TextPostStyle } from '../../utils/deviceSettings';
import { TEXT_FONTS, TEXT_BACKGROUNDS, textBackgroundFor, textFontFor, textInkFor, previewTextFonts } from '../../utils/textFonts';

/** The lists you mute or block (Settings → Moderation Lists). */
type ModLists = { muted: AppBskyGraphDefs.ListView[]; blocked: AppBskyGraphDefs.ListView[] };

export type SaveFn = (run: () => Promise<unknown>, optimistic?: (prefs: BskyPreferences) => BskyPreferences) => void;
export type Toast = (message: string) => void;

const SAVE_ERROR = 'Couldn\'t save. Check your connection and try again.';

// -- Small shared pieces --------------------------------------------------------

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="px-3.5 py-5 text-center text-[11px] text-gray-500">{children}</div>
);

export const SmallButton: React.FC<{ onClick: () => void; children: React.ReactNode; label?: string; disabled?: boolean; danger?: boolean }> = ({ onClick, children, label, disabled, danger }) => (
    <button
        onClick={onClick}
        aria-label={label}
        disabled={disabled}
        className={`px-3 py-1 rounded-full border text-[11px] font-bold flex-shrink-0 disabled:opacity-40 transition-colors ${danger ? 'bg-red-500/5 border-red-500/20 text-red-400 hover:bg-red-500/10' : 'bg-white/5 border-white/10 text-gray-200 hover:bg-white/10'}`}
    >
        {children}
    </button>
);

/** One account / list / service in a list, with an action on the right. */
export const ListRow: React.FC<{ avatar?: string; title: string; subtitle?: string; isLast: boolean; children?: React.ReactNode; round?: boolean }> = ({ avatar, title, subtitle, isLast, children, round = true }) => (
    <div className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${!isLast ? 'border-b border-white/5' : ''}`}>
        <div className="flex items-center gap-3 min-w-0">
            {avatar || round ? (
                <img src={round ? avatarOr(avatar) : avatar} alt="" className={`w-8 h-8 ${round ? 'rounded-full' : 'rounded-lg'} object-cover bg-white/5 flex-shrink-0`} />
            ) : (
                <div className={`w-8 h-8 ${round ? 'rounded-full' : 'rounded-lg'} bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 flex-shrink-0`}><Icons.User size={14} /></div>
            )}
            <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-gray-200 truncate">{title}</div>
                {subtitle && <div className="text-[10.5px] text-gray-500 truncate">{subtitle}</div>}
            </div>
        </div>
        {children}
    </div>
);

const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; role?: string }> = ({ on, onClick, children, disabled, role = 'checkbox' }) => (
    <button
        role={role}
        aria-checked={on}
        onClick={onClick}
        disabled={disabled}
        className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold border transition-colors disabled:opacity-40 ${on ? 'bg-blue-500/15 border-blue-400/40 text-blue-100' : 'bg-white/[0.03] border-white/10 text-gray-400 hover:text-gray-200'}`}
    >
        {children}
    </button>
);

const ChipBox: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => (
    <div role="group" aria-label={label} className="no-drag flex flex-wrap gap-1.5 p-3 bg-white/5 rounded-xl border border-white/5">{children}</div>
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = (props) => (
    <input
        {...props}
        className="flex-1 min-w-0 bg-white/5 border border-white/5 focus:border-white/15 text-[13px] font-medium text-white placeholder-gray-600 rounded-xl px-3.5 py-2.5 outline-none"
    />
);

export const PrimaryButton: React.FC<{ onClick: () => void; disabled?: boolean; children: React.ReactNode }> = ({ onClick, disabled, children }) => (
    <button onClick={onClick} disabled={disabled} className="px-4 rounded-xl bg-white text-black text-[12px] font-black disabled:opacity-30 active:scale-95 transition-all">{children}</button>
);

const LABEL_CHOICES: { value: LabelVisibility; label: string }[] = [
    { value: 'ignore', label: 'Show' },
    { value: 'warn', label: 'Warn' },
    { value: 'hide', label: 'Hide' },
];

/** Show / Warn / Hide for one label. */
const LabelChoice: React.FC<{ title: string; description?: string; current: LabelVisibility; locked?: boolean; disabled?: boolean; onChange: (v: LabelVisibility) => void; isLast: boolean }> = ({ title, description, current, locked, disabled, onChange, isLast }) => (
    <div className={`px-3.5 py-2.5 ${!isLast ? 'border-b border-white/5' : ''}`}>
        <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-gray-200 leading-tight">{title}</div>
                {description && <div className="text-[10px] text-gray-500 leading-tight mt-0.5">{description}</div>}
            </div>
            <div role="radiogroup" aria-label={title} className={`flex bg-white/5 border border-white/10 rounded-full p-0.5 flex-shrink-0 ${locked ? 'opacity-40' : ''}`}>
                {LABEL_CHOICES.map(choice => (
                    <button
                        key={choice.value}
                        role="radio"
                        aria-checked={current === choice.value}
                        disabled={locked || disabled}
                        onClick={() => current !== choice.value && onChange(choice.value)}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors ${current === choice.value ? 'bg-white text-black' : 'text-gray-400 hover:text-white'}`}
                    >
                        {choice.label}
                    </button>
                ))}
            </div>
        </div>
    </div>
);

// -- Moderation services (labelers) -------------------------------------------

export const LabelersPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn; toast: Toast }> = ({ prefs, save, toast }) => {
    const subscribed = prefs?.moderationPrefs.labelers ?? [];
    const dids = [BSKY_LABELER_DID, ...subscribed.map(l => l.did).filter(d => d !== BSKY_LABELER_DID)];
    const { data: views } = useSettingQuery(preferenceKeys.labelers(dids), () => fetchLabelers(dids), !!prefs);
    const [openDid, setOpenDid] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const adult = !!prefs?.moderationPrefs.adultContentEnabled;

    const add = async () => {
        if (!draft.trim()) return;
        setBusy(true);
        try {
            const view = await findLabeler(draft);
            if (!view) { toast('That account isn\'t a moderation service'); return; }
            if (dids.includes(view.creator.did)) { toast('You already use this service'); return; }
            setDraft('');
            save(() => addLabeler(view.creator.did), p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, labelers: [...p.moderationPrefs.labelers, { did: view.creator.did, labels: {} }] } }));
        } catch {
            toast('Couldn\'t find that service');
        } finally {
            setBusy(false);
        }
    };
    const remove = (did: string) => save(
        () => removeLabeler(did),
        p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, labelers: p.moderationPrefs.labelers.filter(l => l.did !== did) } }),
    );
    const setLabel = (did: string, label: string, visibility: LabelVisibility) => save(
        () => setLabelerLabelPref(did, label, visibility),
        p => ({ ...p, moderationPrefs: { ...p.moderationPrefs, labelers: p.moderationPrefs.labelers.map(l => l.did === did ? { ...l, labels: { ...l.labels, [label]: visibility } } : l) } }),
    );

    return (
        <>
            <div className="flex gap-2 no-drag">
                <TextInput value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="Service handle, e.g. moderation.example.com" aria-label="Moderation service to add" />
                <PrimaryButton onClick={add} disabled={!draft.trim() || busy || !prefs}>Add</PrimaryButton>
            </div>
            <Section title={`In use (${dids.length})`} icon="ShieldCheck">
                {dids.map((did, idx) => {
                    const view = views?.find((v) => v.creator?.did === did);
                    const isBsky = did === BSKY_LABELER_DID;
                    const defs = (view?.policies?.labelValueDefinitions ?? []).filter((d) => !d.identifier.startsWith('!'));
                    const isOpen = openDid === did;
                    const labelPrefs = subscribed.find(l => l.did === did)?.labels ?? {};
                    return (
                        <div key={did} className={idx < dids.length - 1 ? 'border-b border-white/5' : ''}>
                            <ListRow
                                isLast
                                avatar={view?.creator?.avatar}
                                round={false}
                                title={view?.creator?.displayName || view?.creator?.handle || (isBsky ? 'Bluesky Moderation Service' : did)}
                                subtitle={isBsky ? 'Built in · always on' : `@${view?.creator?.handle ?? '…'}`}
                            >
                                <div className="flex items-center gap-1.5">
                                    {!isBsky && defs.length > 0 && (
                                        <SmallButton onClick={() => setOpenDid(isOpen ? null : did)} label={`Labels of ${view?.creator?.handle ?? did}`}>{isOpen ? 'Close' : 'Labels'}</SmallButton>
                                    )}
                                    {!isBsky && <SmallButton danger onClick={() => remove(did)} label={`Remove ${view?.creator?.handle ?? did}`}>Remove</SmallButton>}
                                </div>
                            </ListRow>
                            {isOpen && (
                                <div className="pb-1 animate-slide-down">
                                    {defs.map((def, i) => {
                                        const locked = !!def.adultOnly && !adult;
                                        const name = def.locales?.[0]?.name || def.identifier;
                                        const current: LabelVisibility = locked ? 'hide' : labelPrefs[def.identifier] ?? (def.defaultSetting as LabelVisibility) ?? 'warn';
                                        return (
                                            <LabelChoice
                                                key={def.identifier} isLast={i === defs.length - 1} title={name}
                                                description={locked ? 'Turn on adult content to change' : def.locales?.[0]?.description}
                                                current={current} locked={locked} disabled={!prefs}
                                                onChange={(v) => setLabel(did, def.identifier, v)}
                                            />
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </Section>
            <Note>Moderation services label posts and accounts. Bluesky's own service is always on: its labels are in Content Filters. Shared with every Bluesky app.</Note>
        </>
    );
};

// -- Muted / blocked accounts ---------------------------------------------------

export const MutedAccountsPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { data: accounts, isLoading } = useSettingQuery(preferenceKeys.mutedAccounts(), fetchMutedAccounts);
    const unmute = useSettingMutation<AppBskyActorDefs.ProfileView[], string>(preferenceKeys.mutedAccounts, unmuteAccount, (list, did) => (list ?? []).filter(a => a.did !== did));
    return (
        <>
            <Section title={countOf(accounts?.length, 'account')} icon="VolumeX">
                {!accounts?.length ? <Empty>{isLoading ? 'Loading…' : 'You haven\'t muted anyone.'}</Empty> : accounts.map((a, idx) => (
                    <ListRow key={a.did} avatar={a.avatar} title={a.displayName || a.handle} subtitle={`@${a.handle}`} isLast={idx === accounts.length - 1}>
                        <SmallButton onClick={() => unmute.mutate(a.did, { onError: () => toast(SAVE_ERROR) })} label={`Unmute ${a.handle}`}>Unmute</SmallButton>
                    </ListRow>
                ))}
            </Section>
            <Note>Their posts and notifications are hidden from you. They aren't told. Muting is private.</Note>
        </>
    );
};

export const BlockedAccountsPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { data: accounts, isLoading } = useSettingQuery(preferenceKeys.blockedAccounts(), fetchBlockedAccounts);
    const unblock = useSettingMutation<AppBskyActorDefs.ProfileView[], { did: string; uri: string }>(preferenceKeys.blockedAccounts, ({ uri }) => unblockAccount(uri), (list, { did }) => (list ?? []).filter(a => a.did !== did));
    return (
        <>
            <Section title={countOf(accounts?.length, 'account')} icon="UserX">
                {!accounts?.length ? <Empty>{isLoading ? 'Loading…' : 'You haven\'t blocked anyone.'}</Empty> : accounts.map((a, idx) => (
                    <ListRow key={a.did} avatar={a.avatar} title={a.displayName || a.handle} subtitle={`@${a.handle}`} isLast={idx === accounts.length - 1}>
                        <SmallButton onClick={() => a.viewer?.blocking && unblock.mutate({ did: a.did, uri: a.viewer.blocking }, { onError: () => toast(SAVE_ERROR) })} disabled={!a.viewer?.blocking} label={`Unblock ${a.handle}`}>Unblock</SmallButton>
                    </ListRow>
                ))}
            </Section>
            <Note>Blocked accounts can't reply to, mention or interact with you, and you won't see each other's posts. Blocks are public.</Note>
        </>
    );
};

// -- Moderation lists ---------------------------------------------------------

export const ModerationListsPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const queryClient = useQueryClient();
    const { data, isLoading } = useSettingQuery(preferenceKeys.moderationLists(), async () => {
        const [muted, blocked] = await Promise.all([fetchMutedLists(), fetchBlockedLists()]);
        return { muted, blocked };
    });
    const [pending, setPending] = useState<string | null>(null);
    const leave = async (uri: string, kind: 'muted' | 'blocked') => {
        setPending(uri);
        try {
            await (kind === 'muted' ? unmuteList(uri) : unblockList(uri));
            queryClient.setQueryData(preferenceKeys.moderationLists(), (old: ModLists | undefined) => old && { ...old, [kind]: old[kind].filter((l) => l.uri !== uri) });
        } catch {
            toast(SAVE_ERROR);
        } finally {
            setPending(null);
        }
    };
    const block = (kind: 'muted' | 'blocked', title: string, icon: string, empty: string) => {
        const lists = data?.[kind] ?? [];
        return (
            <Section title={`${title} (${lists.length})`} icon={icon}>
                {!lists.length ? <Empty>{isLoading ? 'Loading…' : empty}</Empty> : lists.map((l, idx) => (
                    <ListRow key={l.uri} avatar={l.avatar} round={false} title={l.name} subtitle={`By @${l.creator?.handle ?? '…'}${l.listItemCount != null ? ` · ${l.listItemCount} accounts` : ''}`} isLast={idx === lists.length - 1}>
                        <SmallButton onClick={() => leave(l.uri, kind)} disabled={pending === l.uri} label={`${kind === 'muted' ? 'Unmute' : 'Unblock'} list ${l.name}`}>{kind === 'muted' ? 'Unmute' : 'Unblock'}</SmallButton>
                    </ListRow>
                ))}
            </Section>
        );
    };
    return (
        <>
            {block('muted', 'Muted', 'VolumeX', 'You don\'t mute any list.')}
            {block('blocked', 'Blocked', 'Ban', 'You don\'t block any list.')}
            <Note>Moderation lists mute or block every account on them at once. You subscribe to them from the list's page.</Note>
        </>
    );
};

// -- Activity subscriptions ----------------------------------------------------

export const SubscriptionsPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { data: accounts, isLoading } = useSettingQuery(preferenceKeys.activitySubscriptions(), fetchActivitySubscriptions);
    const update = useSettingMutation<AppBskyActorDefs.ProfileView[], { did: string; post: boolean; reply: boolean }>(
        preferenceKeys.activitySubscriptions,
        ({ did, post, reply }) => setActivitySubscription(did, { post, reply }),
        (list, { did, post, reply }) => (list ?? [])
            .map(a => a.did === did ? { ...a, viewer: { ...a.viewer, activitySubscription: { post, reply } } } : a)
            .filter(a => a.viewer?.activitySubscription?.post || a.viewer?.activitySubscription?.reply),
    );
    const set = (did: string, post: boolean, reply: boolean) => update.mutate({ did, post, reply }, { onError: () => toast(SAVE_ERROR) });
    return (
        <>
            <Section title={countOf(accounts?.length, 'account')} icon="BellRing">
                {!accounts?.length ? <Empty>{isLoading ? 'Loading…' : 'You aren\'t subscribed to anyone\'s posts.'}</Empty> : accounts.map((a, idx) => {
                    const sub = a.viewer?.activitySubscription ?? { post: false, reply: false };
                    return (
                        <ListRow key={a.did} avatar={a.avatar} title={a.displayName || a.handle} subtitle={`@${a.handle}`} isLast={idx === accounts.length - 1}>
                            <div className="flex items-center gap-1.5">
                                <Chip on={!!sub.reply} onClick={() => set(a.did, true, !sub.reply)}>Replies too</Chip>
                                <SmallButton danger onClick={() => set(a.did, false, false)} label={`Unsubscribe from ${a.handle}`}>Remove</SmallButton>
                            </div>
                        </ListRow>
                    );
                })}
            </Section>
            <Note>You get a notification when these accounts post. Shared with every Bluesky app.</Note>
        </>
    );
};

// -- Push notifications ----------------------------------------------------------

export const PUSH_ROWS: { key: string; label: string; icon: string }[] = [
    { key: 'like', label: 'Likes', icon: 'Heart' },
    { key: 'follow', label: 'New Followers', icon: 'UserPlus' },
    { key: 'reply', label: 'Replies', icon: 'MessageSquare' },
    { key: 'mention', label: 'Mentions', icon: 'AtSign' },
    { key: 'quote', label: 'Quotes', icon: 'Quote' },
    { key: 'repost', label: 'Reposts', icon: 'Repeat' },
    { key: 'likeViaRepost', label: 'Likes of Your Reposts', icon: 'Heart' },
    { key: 'repostViaRepost', label: 'Reposts of Your Reposts', icon: 'Repeat' },
    { key: 'subscribedPost', label: 'Posts From Subscriptions', icon: 'BellRing' },
    { key: 'starterpackJoined', label: 'Starter Pack Joins', icon: 'Package' },
    { key: 'verified', label: 'Verified', icon: 'ShieldCheck' },
    { key: 'unverified', label: 'Verification Removed', icon: 'ShieldAlert' },
];
/** These two are the chat service's own (`chat.bsky.notification`): the `chat` of the list above is no longer used by Bluesky. */
export const PUSH_CHAT_ROWS: { key: 'chat' | 'chatRequest'; label: string; icon: string }[] = [
    { key: 'chat', label: 'Chats', icon: 'MessageCircle' },
    { key: 'chatRequest', label: 'Message Requests', icon: 'Inbox' },
];

/** `chatElsewhere`: where the chats' are changed when this sign-in can't. */
export const PushPage: React.FC<{ toast: Toast; chatElsewhere?: string }> = ({ toast, chatElsewhere }) => {
    const { data: chatPrefs } = useChatNotificationPreferencesQuery();
    const chatMutation = useChatNotificationPreferenceMutation();
    const { data: prefs } = useNotificationPreferencesQuery();
    const mutation = useNotificationPreferenceMutation();
    return (
        <>
            <Section>
                {PUSH_ROWS.map((row) => {
                    const pref = prefs?.[row.key];
                    const item: SettingItem = {
                        id: `push.${row.key}`, label: row.label, icon: row.icon, kind: 'toggle', value: !!pref?.push, loading: !prefs,
                        onSelect: (on: boolean) => mutation.mutate({ [row.key]: { ...pref, push: on } }, { onError: () => toast(SAVE_ERROR) }),
                    };
                    return <SettingRow key={row.key} item={item} isLast={false} expanded={false} onExpand={() => {}} />;
                })}
                {PUSH_CHAT_ROWS.map((row, idx) => {
                    const pref = chatPrefs?.[row.key];
                    const item: SettingItem = {
                        id: `push.${row.key}`, label: row.label, icon: row.icon, kind: 'toggle', value: !!pref?.push, loading: !chatPrefs, elsewhere: chatElsewhere,
                        onSelect: (on: boolean) => chatMutation.mutate({ key: row.key, value: { include: pref?.include ?? 'all', push: on } }, { onError: () => toast(SAVE_ERROR) }),
                    };
                    return <SettingRow key={row.key} item={item} isLast={idx === PUSH_CHAT_ROWS.length - 1} expanded={false} onExpand={() => {}} />;
                })}
            </Section>
            <Note>{hasPhoneAlerts
                ? 'What alerts you on this phone while SkyReels is closed (Notifications → Alerts on This Phone). Kept on Bluesky, so its official app follows them too.'
                : 'Alerts on your phone: from Bluesky\'s official app, and from SkyReels\' Android app when its Alerts on This Phone is on. A browser doesn\'t show them. Kept for you on Bluesky.'}</Note>
        </>
    );
};

// -- Interests -----------------------------------------------------------------

export const InterestsPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn }> = ({ prefs, save }) => {
    const tags = prefs?.interests?.tags ?? [];
    const toggle = (id: string) => {
        const next = tags.includes(id) ? tags.filter(t => t !== id) : [...tags, id];
        save(() => setInterests(next), p => ({ ...p, interests: { ...p.interests, tags: next } }));
    };
    return (
        <>
            <ChipBox label="Interests">
                {INTEREST_TAGS.map(tag => <Chip key={tag.id} on={tags.includes(tag.id)} disabled={!prefs} onClick={() => toggle(tag.id)}>{tag.label}</Chip>)}
            </ChipBox>
            <Note>Bluesky uses your interests to suggest feeds and accounts. Shared with every Bluesky app.</Note>
        </>
    );
};

// -- Languages (this device) -------------------------------------------------------

export const LanguagesPage: React.FC<{ settings: Partial<DeviceSettings>; onChange: (changes: Partial<DeviceSettings>) => void }> = ({ settings, onChange }) => {
    const content = settings.contentLanguages ?? [];
    const post = settings.postLanguage ?? '';
    const toggle = (code: string) => onChange({ contentLanguages: content.includes(code) ? content.filter(c => c !== code) : [...content, code] });
    return (
        <>
            <Section title="Your posts" icon="Edit3">
                <div className="p-3 no-drag flex flex-wrap gap-1.5" role="radiogroup" aria-label="Post language">
                    <Chip role="radio" on={!post} onClick={() => onChange({ postLanguage: '' })}>Not set</Chip>
                    {LANGUAGES.map(l => <Chip role="radio" key={l.code} on={post === l.code} onClick={() => onChange({ postLanguage: l.code })}>{l.name}</Chip>)}
                </div>
            </Section>
            <Note>Your new posts are tagged with this language, so people who filter by language can find them.</Note>
            <Section title="What you see" icon="Eye">
                <div className="p-3 no-drag flex flex-wrap gap-1.5" role="group" aria-label="Content languages">
                    {LANGUAGES.map(l => <Chip key={l.code} on={content.includes(l.code)} onClick={() => toggle(l.code)}>{l.name}</Chip>)}
                </div>
            </Section>
            <Note>Feeds that support it only show posts in these languages. None selected = all languages. Stored on this device.</Note>
        </>
    );
};

// -- Birthday ------------------------------------------------------------------

const toDateInput = (value?: Date | string) => {
    const d = value ? new Date(value) : undefined;
    return d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
};

export const BirthdayPage: React.FC<{ prefs?: BskyPreferences; save: SaveFn; toast: Toast }> = ({ prefs, save, toast }) => {
    const stored = toDateInput(prefs?.birthDate);
    const [draft, setDraft] = useState<string | null>(null);
    const value = draft ?? stored;
    const submit = () => {
        if (!value || value === stored) return;
        save(() => setBirthDate(value), p => ({ ...p, birthDate: new Date(value) }));
        setDraft(null);
        toast('Birthday saved');
    };
    return (
        <>
            <div className="flex gap-2 no-drag">
                <TextInput type="date" value={value} max={new Date().toISOString().slice(0, 10)} onChange={e => setDraft(e.target.value)} aria-label="Birthday" disabled={!prefs} />
                <PrimaryButton onClick={submit} disabled={!prefs || !value || value === stored}>Save</PrimaryButton>
            </div>
            <Note>Only you can see it. Bluesky uses it to decide which content and features are available to you (e.g. adult content requires 18+). {prefs?.declaredAge?.isOverAge18 ? 'Bluesky has you as 18 or older.' : ''}</Note>
        </>
    );
};

// -- Two-factor sign-in --------------------------------------------------------------

export const TwoFactorPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const queryClient = useQueryClient();
    const { data: status, isLoading } = useSettingQuery<AccountStatus>(preferenceKeys.accountStatus(), fetchAccountStatus);
    const [step, setStep] = useState<'idle' | 'code' | 'confirmCode'>('idle');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const refresh = () => queryClient.invalidateQueries({ queryKey: preferenceKeys.accountStatus() });

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        try { await fn(); } catch { toast('That didn\'t work. Check the code and try again.'); } finally { setBusy(false); }
    };
    const start = () => run(async () => {
        if (!status?.email) return;
        const needsCode = await requestEmailCode();
        if (needsCode) { setCode(''); setStep('code'); return; }
        await setEmailTwoFactor(status.email, !status.emailAuthFactor);
        toast(status.emailAuthFactor ? 'Two-factor sign-in turned off' : 'Two-factor sign-in turned on');
        refresh();
    });
    const finish = () => run(async () => {
        if (!status?.email) return;
        await setEmailTwoFactor(status.email, !status.emailAuthFactor, code.trim());
        toast(status.emailAuthFactor ? 'Two-factor sign-in turned off' : 'Two-factor sign-in turned on');
        setStep('idle');
        refresh();
    });
    const sendConfirmation = () => run(async () => { await requestEmailConfirmation(); setCode(''); setStep('confirmCode'); });
    const confirm = () => run(async () => {
        if (!status?.email) return;
        await confirmEmail(status.email, code.trim());
        toast('Email confirmed');
        setStep('idle');
        refresh();
    });

    const item: SettingItem = {
        id: 'twoFactor', label: 'Email Code at Sign-in', icon: 'KeyRound', kind: 'toggle', value: !!status?.emailAuthFactor,
        loading: isLoading || busy || !status?.emailConfirmed || step !== 'idle',
        description: status?.email ? `Code sent to ${status.email}` : undefined,
        onSelect: start,
    };

    return (
        <>
            <Section>
                <SettingRow item={item} isLast expanded={false} onExpand={() => {}} />
            </Section>
            {status && !status.emailConfirmed && step === 'idle' && (
                <div className="flex items-center justify-between gap-3 px-2">
                    <span className="text-[11px] text-gray-400">Confirm your email first.</span>
                    <SmallButton onClick={sendConfirmation} disabled={busy}>Send confirmation code</SmallButton>
                </div>
            )}
            {step !== 'idle' && (
                <div className="flex flex-col gap-2 no-drag">
                    <span className="px-1 text-[11px] text-gray-400">We sent a code to {status?.email}. Type it here:</span>
                    <div className="flex gap-2">
                        <TextInput value={code} onChange={e => setCode(e.target.value)} placeholder="XXXXX-XXXXX" aria-label="Code from the email" autoCapitalize="characters" />
                        <PrimaryButton onClick={step === 'code' ? finish : confirm} disabled={!code.trim() || busy}>{step === 'code' ? (status?.emailAuthFactor ? 'Turn off' : 'Turn on') : 'Confirm'}</PrimaryButton>
                    </div>
                    <button onClick={() => setStep('idle')} className="self-start px-1 text-[11px] font-bold text-gray-500 hover:text-gray-300">Cancel</button>
                </div>
            )}
            <Note>When it's on, signing in with your password also asks for a code sent to your email. App passwords don't need it.</Note>
        </>
    );
};

// -- Text post font ------------------------------------------------------------

/** The fonts of the chosen text post style (owner 2026-12-15): sans for Sans, serif for Serif, mono for Mono,
 *  each name written in its own font. */
/** App Text Size (owner 2026-12-29): a slider with a sample that follows it; the app itself changes on letting go, or
 *  the slider would move away from under the finger. */
export const TextScalePage: React.FC<{ settings: Partial<DeviceSettings>; onChange: (changes: Partial<DeviceSettings>) => void }> = ({ settings, onChange }) => {
    const saved = settings.textScale ?? 100;
    const [percent, setPercent] = useState(saved);
    useEffect(() => setPercent(saved), [saved]);
    const save = () => { if (percent !== saved) onChange({ textScale: percent }); };
    return (
        <>
            <Section title="Sample" icon="Eye">
                <div data-text-scale-sample className="px-3.5 py-3 h-[150px] flex flex-col justify-center gap-1.5 overflow-hidden" style={{ ['--text-scale' as string]: percent / 100 }}>
                    <span className="text-[14px] font-bold leading-tight text-white">Names and titles</span>
                    <span className="text-[13px] leading-snug text-gray-200">Captions, comments and messages look like this, line after line.</span>
                    <span className="text-[11px] leading-tight text-gray-500">Times, counts and small details</span>
                </div>
            </Section>
            <Section title="Size" icon="ALargeSmall">
                <div className="px-3.5 pt-3 pb-3.5" style={{ ['--text-scale' as string]: 1 }}>
                    <div className="flex items-center justify-between h-7">
                        <span data-text-scale className="text-[13px] font-bold text-white tabular-nums">{percent} %</span>
                        <button onClick={() => onChange({ textScale: 100 })} disabled={saved === 100} className="no-drag h-7 px-3 rounded-full bg-white/10 text-[11.5px] font-bold text-white transition-opacity disabled:opacity-0">Back to 100 %</button>
                    </div>
                    <div className="no-drag mt-2 flex items-center gap-3 text-gray-300" data-no-sheet-drag data-no-tab-swipe>
                        <span aria-hidden className="text-[12px] font-bold">A</span>
                        <input type="range" aria-label="App text size" aria-valuetext={`${percent} %`} {...TEXT_SCALE} value={percent}
                            onChange={(e) => setPercent(Number(e.target.value))} onPointerUp={save} onTouchEnd={save} onKeyUp={save} onBlur={save}
                            className="flex-1 min-w-0 h-8 accent-blue-500" />
                        <span aria-hidden className="text-[20px] font-bold leading-none">A</span>
                    </div>
                </div>
            </Section>
            <Note>For every word in the app, on top of the size set in your phone. The words of text-only posts have their own size in Text Posts Style. Stored on this device.</Note>
        </>
    );
};

export const TextFontPage: React.FC<{ settings: Partial<DeviceSettings>; onChange: (changes: Partial<DeviceSettings>) => void }> = ({ settings, onChange }) => {
    const style: TextPostStyle = settings.textStyle ?? 'sans';
    const current = textFontFor(style, settings.textFonts?.[style]);
    useEffect(() => { previewTextFonts(style); }, [style]);
    const kind = style === 'sans' ? 'Sans' : style === 'serif' ? 'Serif' : 'Mono';
    return (
        <>
            <Section title={kind} icon="Type">
                <div role="radiogroup" aria-label={`${kind} fonts`}>
                    {TEXT_FONTS[style].map((font, i, list) => {
                        const on = font.family === current.family;
                        return (
                            <button
                                key={font.family}
                                role="radio"
                                aria-checked={on}
                                aria-label={font.family}
                               
                                onClick={() => onChange({ textFonts: { ...(settings.textFonts ?? {}), [style]: font.family } })}
                                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left no-drag transition-colors active:bg-white/[0.06] ${i < list.length - 1 ? 'border-b border-white/[0.05]' : ''}`}
                            >
                                <div className="flex-1 min-w-0">
                                    <div className="text-[19px] leading-tight text-white truncate" style={{ fontFamily: `'${font.family}', ${style === 'mono' ? 'monospace' : style === 'serif' ? 'serif' : 'sans-serif'}`, fontWeight: font.weight }}>{font.family}</div>
                                    <div className="text-[10.5px] text-gray-500 mt-0.5 truncate">{font.note}{i === 0 ? ' · the style’s own' : ''}</div>
                                </div>
                                {on && <Icons.Check size={16} strokeWidth={3} className="text-blue-400 flex-shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            </Section>
            <Note>These fonts are for the {kind} style; change the style to see the others. All are free fonts. Stored on this device.</Note>
        </>
    );
};

// -- Text post background ----------------------------------------------------------

/** The text posts' background colours, dark and light (owner 2026-12-15). Each swatch shows "Aa" in the colour
 *  the words will take on it (black or white, by contrast). */
export const TextBackgroundSection: React.FC<{ settings: Partial<DeviceSettings>; onChange: (changes: Partial<DeviceSettings>) => void }> = ({ settings, onChange }) => {
    const current = textBackgroundFor(settings.textBackground);
    const row = (title: string, icon: string, list: typeof TEXT_BACKGROUNDS.dark) => (
        <div className="px-3.5 py-2.5">
            <SectionTitle title={title} icon={icon} className="mb-2" />
            <div role="radiogroup" aria-label={`${title} backgrounds`} className="grid grid-cols-7 gap-2">
                {list.map((b) => {
                    const on = b.id === current.id;
                    const { ink } = textInkFor(b.color);
                    return (
                        <button
                            key={b.id}
                            role="radio"
                            aria-checked={on}
                            aria-label={b.name}
                            title={b.name}
                           
                            onClick={() => onChange({ textBackground: b.id })}
                            className={`no-drag aspect-square rounded-[12px] flex items-center justify-center text-[13px] font-bold transition-[box-shadow] ${on ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#121212]' : 'ring-1 ring-white/15'}`}
                            style={{ background: b.color, color: ink }}
                        >
                            {on ? <Icons.Check size={16} strokeWidth={3} /> : 'Aa'}
                        </button>
                    );
                })}
            </div>
        </div>
    );
    return (
        <Section title="Background" icon="Palette">
            {row('Dark', 'Moon', TEXT_BACKGROUNDS.dark)}
            <div className="border-t border-white/5" />
            {row('Light', 'Sun', TEXT_BACKGROUNDS.light)}
        </Section>
    );
};
