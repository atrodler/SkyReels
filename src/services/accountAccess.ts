/**
 * What the signed-in session may do with the account itself (owner 2026-12-19: Settings greys what it can't, with an
 * arrow to where it is done). Read from Bluesky's own server code (PDS, `auth-scope.ts`, `server/*.ts`):
 *
 * | action                                   | main password | app password | Sign in with Bluesky |
 * |------------------------------------------|---------------|--------------|----------------------|
 * | change handle (`identity.updateHandle`)  | yes           | yes          | no                   |
 * | confirm email                            | yes           | yes          | no                   |
 * | change email, two-factor (`updateEmail`) | yes           | no           | no                   |
 * | change password (reset code by email)    | yes           | yes          | yes                  |
 * | see / revoke app passwords               | yes           | yes          | no                   |
 * | create an app password                   | yes           | no           | no                   |
 * | deactivate, delete the account           | yes           | no           | no                   |
 * | chats (`chat.bsky.*`)                     | yes           | only one with "Allow access to your direct messages" | yes |
 *
 * Everything else in Settings (preferences, records) works with any of them.
 */
export type AccessLevel = 'full' | 'appPasswordPrivileged' | 'appPassword' | 'oauth';
export type AccountAction =
    | 'handle' | 'emailConfirm' | 'emailChange' | 'twoFactor' | 'password'
    | 'appPasswords' | 'createAppPassword' | 'deactivate' | 'delete' | 'chat';

/** The access a password session's token carries (its `scope`). A token that can't be read counts as an app password. */
export const accessFromJwt = (jwt?: string): AccessLevel => {
    try {
        const part = (jwt ?? '').split('.')[1];
        const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.scope === 'com.atproto.access') return 'full';
        if (payload.scope === 'com.atproto.appPassPrivileged') return 'appPasswordPrivileged';
    } catch { /* not a readable token */ }
    return 'appPassword';
};

const ALLOWED: Record<AccountAction, AccessLevel[]> = {
    handle: ['full', 'appPasswordPrivileged', 'appPassword'],
    emailConfirm: ['full', 'appPasswordPrivileged', 'appPassword'],
    emailChange: ['full'],
    twoFactor: ['full'],
    password: ['full', 'appPasswordPrivileged', 'appPassword', 'oauth'],
    appPasswords: ['full', 'appPasswordPrivileged', 'appPassword'],
    createAppPassword: ['full'],
    deactivate: ['full'],
    delete: ['full'],
    chat: ['full', 'appPasswordPrivileged', 'oauth'],
};

export const canDo = (level: AccessLevel, action: AccountAction) => ALLOWED[action].includes(level);
