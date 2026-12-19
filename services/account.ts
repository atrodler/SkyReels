import { agent, rememberOwnHandle } from './atp';

/**
 * Managing the account itself from Settings (owner 2026-12-19): handle, email, password, app passwords, deactivate,
 * delete, hiding from algorithmic feeds and the chat data. Which of them a session may use: `accountAccess.ts`.
 * Every function throws on failure.
 */

const CHAT_PROXY = { headers: { 'atproto-proxy': 'did:web:api.bsky.chat#bsky_chat' } };

const did = () => {
    if (!agent.did) throw new Error('Not signed in');
    return agent.did;
};

// -- Handle ---------------------------------------------------------------------

/** The domains this server gives handles under (".bsky.social"). */
export const fetchHandleDomains = async (): Promise<string[]> => {
    const { data } = await agent.com.atproto.server.describeServer();
    return data.availableUserDomains ?? [];
};

export const changeHandle = async (handle: string) => {
    did();
    await agent.com.atproto.identity.updateHandle({ handle });
    rememberOwnHandle(handle);
};

// -- Email ----------------------------------------------------------------------

/** Step 1 of a new email: Bluesky sends a code to the current one when it is confirmed (true = a code is needed). */
export const requestEmailChange = async (): Promise<boolean> => {
    did();
    return !!(await agent.com.atproto.server.requestEmailUpdate()).data.tokenRequired;
};

export const changeEmail = async (email: string, token?: string) => {
    did();
    await agent.com.atproto.server.updateEmail({ email, token: token || undefined });
};

// -- Password: a reset code by email (no session needed, so it works however you signed in) ---------------------

export const sendPasswordResetCode = async (email: string) => {
    await agent.com.atproto.server.requestPasswordReset({ email });
};

export const setNewPassword = async (token: string, password: string) => {
    await agent.com.atproto.server.resetPassword({ token, password });
};

// -- App passwords ----------------------------------------------------------------

export interface AppPassword { name: string; createdAt: string; privileged: boolean }

export const fetchAppPasswords = async (): Promise<AppPassword[]> => {
    did();
    const { data } = await agent.com.atproto.server.listAppPasswords();
    return data.passwords.map((p) => ({ name: p.name, createdAt: p.createdAt, privileged: !!p.privileged }));
};

/** The new password is shown once: Bluesky never gives it again. */
export const createAppPassword = async (name: string, privileged: boolean): Promise<string> => {
    did();
    return (await agent.com.atproto.server.createAppPassword({ name, privileged })).data.password;
};

export const revokeAppPassword = async (name: string) => {
    did();
    await agent.com.atproto.server.revokeAppPassword({ name });
};

// -- Deactivate / delete -----------------------------------------------------------------

export const deactivateAccount = async () => {
    did();
    await agent.com.atproto.server.deactivateAccount({});
};

/** Turns a deactivated account back on (signing in with the main password). */
export const activateAccount = async () => {
    did();
    await agent.com.atproto.server.activateAccount();
};

/** Step 1 of deleting: Bluesky emails a code. */
export const requestAccountDeletion = async () => {
    did();
    await agent.com.atproto.server.requestAccountDelete();
};

/** Step 2: the code and the account's main password. Can't be undone. */
export const deleteAccount = async (password: string, token: string) => {
    await agent.com.atproto.server.deleteAccount({ did: did(), password, token });
};

// -- Hide from algorithmic feeds (`app.bsky.actor.contentVisibilityDeclaration`) ---------------------------

const VISIBILITY = 'app.bsky.actor.contentVisibilityDeclaration';

/** True when the account asks feeds and recommendations not to pick its posts (a missing record means false). */
export const fetchHiddenFromAlgorithms = async (): Promise<boolean> => {
    try {
        const { data } = await agent.com.atproto.repo.getRecord({ repo: did(), collection: VISIBILITY, rkey: 'self' });
        return !!(data.value as { hideFromAlgorithmicRecommendations?: boolean })?.hideFromAlgorithmicRecommendations;
    } catch (e) {
        const err = e as { error?: string; message?: string } | null | undefined;
        if (err?.error === 'RecordNotFound' || /could not locate record/i.test(err?.message || '')) return false;
        throw e;
    }
};

export const setHiddenFromAlgorithms = async (hidden: boolean) => {
    await agent.com.atproto.repo.putRecord({
        repo: did(), collection: VISIBILITY, rkey: 'self',
        record: { $type: VISIBILITY, hideFromAlgorithmicRecommendations: hidden },
    });
};

// -- Chat data --------------------------------------------------------------------------------

/** All your chats and messages, as Bluesky's chat service exports them (one JSON object per line). */
export const exportChatData = async (): Promise<Blob> => {
    did();
    const { data } = await agent.chat.bsky.actor.exportAccountData({}, CHAT_PROXY);
    return new Blob([data as BlobPart], { type: 'application/jsonl' });
};

/** Deletes every chat and message of the account on Bluesky's chat service. Can't be undone. */
export const deleteChatData = async () => {
    did();
    await agent.chat.bsky.actor.deleteAccount(undefined, CHAT_PROXY);
};
