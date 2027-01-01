import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Icons } from '../../constants';
import { Section, SectionTitle, Note, SettingRow } from './SettingsParts';
import { Empty, SmallButton, ListRow, TextInput, PrimaryButton, type Toast } from './SettingsPages';
import { preferenceKeys, useSettingQuery } from '../../hooks/usePreferences';
import { fetchAccountStatus, requestEmailConfirmation, confirmEmail, type AccountStatus } from '../../services/preferences';
import {
    fetchHandleDomains, changeHandle, requestEmailChange, changeEmail, sendPasswordResetCode, setNewPassword,
    fetchAppPasswords, createAppPassword, revokeAppPassword, type AppPassword,
    deactivateAccount, requestAccountDeletion, deleteAccount, exportChatData, deleteChatData,
} from '../../services/account';
import { agent, currentHandle, logout } from '../../services/atp';
import type { ErrorLike } from '../../types';

/*
 * Settings pages that manage the account itself (owner 2026-12-19): handle, email, password, app passwords,
 * deactivate, delete, chat data. SettingsDrawer only opens the ones the session may use (services/accountAccess.ts);
 * the others are greyed rows with an arrow to bsky.app. docs/specs/settings.md.
 */

/** Where Bluesky's app does what this session can't. */
export const BSKY_ACCOUNT = 'https://bsky.app/settings/account';

/** One action at a time; a failure says so with Bluesky's own reason when it gives one. */
const useRun = (toast: Toast) => {
    const [busy, setBusy] = useState(false);
    const run = async (fn: () => Promise<void>, failed = 'That didn\'t work. Try again.') => {
        if (busy) return;
        setBusy(true);
        try { await fn(); } catch (e) { const err = e as ErrorLike; toast(err?.message && err.message.length < 120 ? `${failed} (${err.message})` : failed); } finally { setBusy(false); }
    };
    return { busy, run };
};

/** `icon`: its name is a title like the others; without it (a code sent to an address) a plain line. */
const Field: React.FC<{ label: string; icon?: string; children: React.ReactNode }> = ({ label, icon, children }) => (
    <label className="flex flex-col gap-1 no-drag">
        {icon ? <SectionTitle as="span" title={label} icon={icon} className="px-2 pt-[3px]" /> : <span className="px-2 text-[10.5px] font-bold text-gray-400">{label}</span>}
        <div className="flex gap-2">{children}</div>
    </label>
);

/** A dangerous button: the first tap arms it, the second does it. */
const ConfirmButton: React.FC<{ label: string; confirm: string; onConfirm: () => void; disabled?: boolean }> = ({ label, confirm, onConfirm, disabled }) => {
    const [armed, setArmed] = useState(false);
    return (
        <button
            onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
            disabled={disabled}
            className={`no-drag w-full h-11 rounded-xl text-[13px] font-black transition-colors disabled:opacity-40 ${armed ? 'bg-red-600 text-white' : 'bg-red-500/10 border border-red-500/25 text-red-400'}`}
        >
            {armed ? confirm : label}
        </button>
    );
};

const useAccountStatus = () => useSettingQuery<AccountStatus>(preferenceKeys.accountStatus(), fetchAccountStatus);

// -- Handle ------------------------------------------------------------------------------------------------

export const HandlePage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const queryClient = useQueryClient();
    const { data: domains } = useSettingQuery<string[]>(['handleDomains'], fetchHandleDomains);
    const suffix = domains?.[0] ?? '.bsky.social';
    const [mode, setMode] = useState<'server' | 'own'>('server');
    const [name, setName] = useState('');
    const [domain, setDomain] = useState('');
    const { busy, run } = useRun(toast);
    const handle = mode === 'server' ? `${name.trim().toLowerCase()}${suffix}` : domain.trim().toLowerCase().replace(/^@/, '');
    const ready = mode === 'server' ? /^[a-z0-9][a-z0-9-]{1,}$/.test(name.trim().toLowerCase()) : /^[a-z0-9.-]+\.[a-z]{2,}$/.test(handle);
    const change = () => run(async () => {
        await changeHandle(handle);
        toast(`Your handle is now @${handle}`);
        setName(''); setDomain('');
        queryClient.invalidateQueries();
    }, mode === 'own' ? 'Bluesky couldn\'t verify that domain yet' : 'Couldn\'t change the handle');

    return (
        <>
            <Section title="Current handle" icon="AtSign">
                <ListRow title={`@${currentHandle() ?? ''}`} subtitle="How people find and mention you" isLast round={false} />
            </Section>
            <div role="tablist" aria-label="Kind of handle" className="no-drag flex gap-[3px] p-[3px] rounded-[12px] bg-black/70 border border-white/[0.06]">
                {([['server', `Name${suffix}`], ['own', 'My own domain']] as const).map(([value, label]) => (
                    <button key={value} role="tab" aria-selected={mode === value} onClick={() => setMode(value)}
                        className={`flex-1 h-[34px] rounded-[9px] text-[11.5px] font-bold transition-colors ${mode === value ? 'bg-white/[0.13] text-white' : 'text-gray-400'}`}>{label}</button>
                ))}
            </div>
            {mode === 'server' ? (
                <Field label="New handle" icon="Pencil">
                    <div className="flex-1 min-w-0 flex items-center bg-white/5 border border-white/5 rounded-xl pr-3.5">
                        <input value={name} onChange={e => setName(e.target.value)} placeholder="yourname" aria-label="New handle" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-white placeholder-gray-600 px-3.5 py-2.5 outline-none" />
                        <span className="text-[12px] text-gray-500">{suffix}</span>
                    </div>
                    <PrimaryButton onClick={change} disabled={!ready || busy}>Change</PrimaryButton>
                </Field>
            ) : (
                <>
                    <Field label="Your domain" icon="Globe">
                        <TextInput value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" aria-label="Your domain" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                        <PrimaryButton onClick={change} disabled={!ready || busy}>Verify</PrimaryButton>
                    </Field>
                    <div data-handle-steps className="flex flex-col gap-1.5 p-3 bg-white/5 rounded-xl border border-white/5 text-[11px] text-gray-300 leading-snug">
                        <span>First prove the domain is yours, in one of two ways:</span>
                        <span>• A DNS <b>TXT</b> record named <code className="text-blue-300">_atproto.{handle || 'example.com'}</code> with the value <code className="text-blue-300 break-all">did={agent.did}</code></span>
                        <span>• Or a file at <code className="text-blue-300 break-all">https://{handle || 'example.com'}/.well-known/atproto-did</code> containing <code className="text-blue-300 break-all">{agent.did}</code></span>
                        <span className="text-gray-500">Then tap Verify. DNS changes can take a while to show.</span>
                    </div>
                </>
            )}
            <Note>Your old handle stops working, and links that used it break. Your posts and followers stay.</Note>
        </>
    );
};

// -- Email -------------------------------------------------------------------------------------------------

export const EmailPage: React.FC<{ toast: Toast; canChange: boolean }> = ({ toast, canChange }) => {
    const queryClient = useQueryClient();
    const { data: status, isLoading } = useAccountStatus();
    const [step, setStep] = useState<'idle' | 'confirmCode' | 'newEmail' | 'changeCode'>('idle');
    const [code, setCode] = useState('');
    const [newEmail, setNewEmail] = useState('');
    const { busy, run } = useRun(toast);
    const refresh = () => queryClient.invalidateQueries({ queryKey: preferenceKeys.accountStatus() });

    const sendConfirmation = () => run(async () => { await requestEmailConfirmation(); setCode(''); setStep('confirmCode'); toast(`Code sent to ${status?.email}`); });
    const confirm = () => run(async () => { await confirmEmail(status!.email!, code.trim()); toast('Email confirmed'); setStep('idle'); refresh(); }, 'That code didn\'t work');
    const startChange = () => run(async () => {
        const needsCode = await requestEmailChange();
        if (needsCode) { setCode(''); setStep('changeCode'); toast(`Code sent to ${status?.email}`); return; }
        await changeEmail(newEmail.trim());
        toast('Email changed. Confirm the new one.');
        setStep('idle'); setNewEmail(''); refresh();
    });
    const finishChange = () => run(async () => {
        await changeEmail(newEmail.trim(), code.trim());
        toast('Email changed. Confirm the new one.');
        setStep('idle'); setNewEmail(''); setCode(''); refresh();
    }, 'That code didn\'t work');
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim());

    return (
        <>
            <Section title="Current email" icon="Mail">
                <ListRow title={isLoading ? '…' : status?.email ?? 'No email'} subtitle={status ? (status.emailConfirmed ? 'Confirmed' : 'Not confirmed yet') : undefined} isLast round={false}>
                    {status && !status.emailConfirmed && step === 'idle' && <SmallButton onClick={sendConfirmation} disabled={busy}>Confirm</SmallButton>}
                    {status?.emailConfirmed && <Icons.BadgeCheck size={16} className="text-green-400" aria-label="Confirmed" />}
                </ListRow>
            </Section>
            {step === 'confirmCode' && (
                <Field label={`Code sent to ${status?.email}`}>
                    <TextInput value={code} onChange={e => setCode(e.target.value)} placeholder="XXXXX-XXXXX" aria-label="Code from the email" autoCapitalize="characters" />
                    <PrimaryButton onClick={confirm} disabled={!code.trim() || busy}>Confirm</PrimaryButton>
                </Field>
            )}
            {canChange ? (
                <>
                    <Field label="New email" icon="Pencil">
                        <TextInput value={newEmail} onChange={e => setNewEmail(e.target.value)} type="email" placeholder="you@example.com" aria-label="New email" disabled={step === 'changeCode'} />
                        {step !== 'changeCode' && <PrimaryButton onClick={startChange} disabled={!validEmail || busy}>Change</PrimaryButton>}
                    </Field>
                    {step === 'changeCode' && (
                        <Field label={`Code sent to ${status?.email}`}>
                            <TextInput value={code} onChange={e => setCode(e.target.value)} placeholder="XXXXX-XXXXX" aria-label="Code to change the email" autoCapitalize="characters" />
                            <PrimaryButton onClick={finishChange} disabled={!code.trim() || busy}>Save</PrimaryButton>
                        </Field>
                    )}
                </>
            ) : (
                <Section>
                    <SettingRow item={{ id: 'changeEmail', label: 'Change Email', icon: 'Mail', kind: 'page', elsewhere: BSKY_ACCOUNT }} isLast expanded={false} onExpand={() => {}} />
                </Section>
            )}
            <Note>A confirmed email lets you reset your password and turn on two-factor sign-in.</Note>
        </>
    );
};

// -- Password ------------------------------------------------------------------------------------------------

export const PasswordPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { data: status } = useAccountStatus();
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const { busy, run } = useRun(toast);
    const address = (email || status?.email || '').trim();
    const send = () => run(async () => { await sendPasswordResetCode(address); setSent(true); toast(`Code sent to ${address}`); });
    const save = () => run(async () => {
        await setNewPassword(code.trim(), password);
        toast('Password changed');
        setSent(false); setCode(''); setPassword('');
    }, 'Couldn\'t change the password');

    return (
        <>
            <Field label="Email of your account" icon="Mail">
                <TextInput value={email || status?.email || ''} onChange={e => setEmail(e.target.value)} type="email" placeholder="you@example.com" aria-label="Email of your account" disabled={sent} />
                {!sent && <PrimaryButton onClick={send} disabled={!/^[^\s@]+@[^\s@]+$/.test(address) || busy}>Send code</PrimaryButton>}
            </Field>
            {sent && (
                <>
                    <Field label="Code from the email" icon="Mail">
                        <TextInput value={code} onChange={e => setCode(e.target.value)} placeholder="XXXXX-XXXXX" aria-label="Code from the email" autoCapitalize="characters" />
                    </Field>
                    <Field label="New password" icon="Lock">
                        <TextInput value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="At least 8 characters" aria-label="New password" autoComplete="new-password" />
                        <PrimaryButton onClick={save} disabled={!code.trim() || password.length < 8 || busy}>Save</PrimaryButton>
                    </Field>
                    <button onClick={() => setSent(false)} className="no-drag self-start px-1 text-[11px] font-bold text-gray-500 hover:text-gray-300">Use another email</button>
                </>
            )}
            <Note>This changes your main Bluesky password. App passwords keep working; Bluesky asks for the new password next time you sign in with the main one.</Note>
        </>
    );
};

// -- App passwords -----------------------------------------------------------------------------------------

export const AppPasswordsPage: React.FC<{ toast: Toast; canCreate: boolean }> = ({ toast, canCreate }) => {
    const queryClient = useQueryClient();
    const key = ['appPasswords', agent.did];
    const { data: passwords, isLoading } = useSettingQuery<AppPassword[]>(key, fetchAppPasswords);
    const [name, setName] = useState('');
    const [privileged, setPrivileged] = useState(false);
    const [created, setCreated] = useState<{ name: string; password: string } | null>(null);
    const [armed, setArmed] = useState<string | null>(null);
    const { busy, run } = useRun(toast);
    const refresh = () => queryClient.invalidateQueries({ queryKey: key });

    const create = () => run(async () => {
        const password = await createAppPassword(name.trim(), privileged);
        setCreated({ name: name.trim(), password });
        setName(''); setPrivileged(false); refresh();
    }, 'Couldn\'t create it');
    const revoke = (n: string) => {
        if (armed !== n) { setArmed(n); return; }
        setArmed(null);
        run(async () => { await revokeAppPassword(n); toast(`"${n}" deleted`); refresh(); }, 'Couldn\'t delete it');
    };
    const copy = () => { if (created) navigator.clipboard?.writeText(created.password).then(() => toast('Copied')).catch(() => {}); };

    return (
        <>
            {created && (
                <div data-new-app-password className="flex flex-col gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-400/30 no-drag">
                    <span className="text-[11px] font-bold text-blue-100">"{created.name}" is ready. Save it now: Bluesky won't show it again.</span>
                    <div className="flex gap-2 items-center">
                        <code className="flex-1 text-[15px] font-mono font-bold text-white tracking-wider select-all">{created.password}</code>
                        <SmallButton onClick={copy}>Copy</SmallButton>
                        <SmallButton onClick={() => setCreated(null)}>Done</SmallButton>
                    </div>
                </div>
            )}
            {canCreate ? (
                <>
                    <Field label="New" icon="Plus">
                        <TextInput value={name} onChange={e => setName(e.target.value)} placeholder="A name, e.g. My laptop" aria-label="App password name" maxLength={32} />
                        <PrimaryButton onClick={create} disabled={name.trim().length < 4 || busy}>Create</PrimaryButton>
                    </Field>
                    <label className="no-drag flex items-center gap-2 px-1 text-[11px] text-gray-300">
                        <input type="checkbox" checked={privileged} onChange={e => setPrivileged(e.target.checked)} className="accent-blue-500" />
                        Allow access to your direct messages
                    </label>
                </>
            ) : (
                <Section>
                    <SettingRow item={{ id: 'createAppPassword', label: 'Create App Password', icon: 'Plus', kind: 'page', elsewhere: 'https://bsky.app/settings/app-passwords' }} isLast expanded={false} onExpand={() => {}} />
                </Section>
            )}
            <Section title="In use" icon="KeyRound">
                {isLoading ? <Empty>Loading…</Empty> : !passwords?.length ? <Empty>No app passwords yet</Empty> : passwords.map((p, i) => (
                    <ListRow key={p.name} title={p.name} subtitle={`Created ${new Date(p.createdAt).toLocaleDateString()}${p.privileged ? ' · direct messages' : ''}`} isLast={i === passwords.length - 1} round={false}>
                        <SmallButton danger onClick={() => revoke(p.name)} disabled={busy} label={`Delete ${p.name}`}>{armed === p.name ? 'Sure?' : 'Delete'}</SmallButton>
                    </ListRow>
                ))}
            </Section>
            <Note>Each app or site you sign in to can have its own password, so you can cut one off without changing your main password. Deleting one signs that app out.</Note>
        </>
    );
};

// -- Deactivate / delete -------------------------------------------------------------------------------------

export const DeactivatePage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { busy, run } = useRun(toast);
    const deactivate = () => run(async () => { await deactivateAccount(); toast('Account deactivated'); await logout(); });
    return (
        <>
            <div className="p-3.5 bg-white/5 rounded-xl border border-white/5 text-[12px] text-gray-300 leading-snug flex flex-col gap-2">
                <span>Your profile, posts and lists are hidden from everyone until you come back.</span>
                <span>To come back, sign in again with your main password: SkyReels asks if you want to reactivate it.</span>
                <span className="text-gray-500">You'll be signed out of SkyReels now.</span>
            </div>
            <ConfirmButton label="Deactivate account" confirm="Tap again to deactivate" onConfirm={deactivate} disabled={busy} />
        </>
    );
};

export const DeleteAccountPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const { data: status } = useAccountStatus();
    const [sent, setSent] = useState(false);
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const { busy, run } = useRun(toast);
    const send = () => run(async () => { await requestAccountDeletion(); setSent(true); toast(`Code sent to ${status?.email ?? 'your email'}`); });
    const remove = () => run(async () => { await deleteAccount(password, code.trim()); toast('Account deleted'); await logout(); }, 'Couldn\'t delete the account');
    return (
        <>
            <div className="p-3.5 bg-red-500/5 rounded-xl border border-red-500/20 text-[12px] text-gray-300 leading-snug flex flex-col gap-2">
                <span className="font-bold text-red-300">This deletes your account and everything in it, for good.</span>
                <span>Posts, likes, follows, lists and your handle. It can't be undone. To only take a break, deactivate it instead.</span>
            </div>
            {!sent ? (
                <PrimaryButton onClick={send} disabled={busy}>Send a code to my email</PrimaryButton>
            ) : (
                <>
                    <Field label="Code from the email" icon="Mail">
                        <TextInput value={code} onChange={e => setCode(e.target.value)} placeholder="XXXXX-XXXXX" aria-label="Code from the email" autoCapitalize="characters" />
                    </Field>
                    <Field label="Your main password" icon="Lock">
                        <TextInput value={password} onChange={e => setPassword(e.target.value)} type="password" aria-label="Your main password" autoComplete="current-password" />
                    </Field>
                    <ConfirmButton label="Delete my account" confirm="Tap again: delete it forever" onConfirm={remove} disabled={!code.trim() || !password || busy} />
                </>
            )}
        </>
    );
};

// -- Chat data ---------------------------------------------------------------------------------------------

export const ChatDataPage: React.FC<{ toast: Toast }> = ({ toast }) => {
    const queryClient = useQueryClient();
    const { busy, run } = useRun(toast);
    const download = () => run(async () => {
        toast('Preparing your chats…');
        const blob = await exportChatData();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bluesky-chats-${currentHandle() ?? 'account'}-${new Date().toISOString().slice(0, 10)}.jsonl`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        toast('Download started');
    }, 'Couldn\'t export your chats');
    const remove = () => run(async () => {
        await deleteChatData();
        toast('Your chats were deleted');
        queryClient.invalidateQueries();
    }, 'Couldn\'t delete your chats');
    return (
        <>
            <Section>
                <SettingRow item={{ id: 'exportChats', label: 'Export Chat Data', icon: 'Download', kind: 'action', description: 'Every chat and message (.jsonl file)', loading: busy, onSelect: download }} isLast expanded={false} onExpand={() => {}} />
            </Section>
            <ConfirmButton label="Delete all my chat data" confirm="Tap again: delete every chat" onConfirm={remove} disabled={busy} />
            <Note>Deleting removes all your chats and messages from Bluesky's chat service. It can't be undone.</Note>
        </>
    );
};
