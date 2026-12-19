import { describe, it, expect } from 'vitest';
import { accessFromJwt, canDo } from '../../src/services/accountAccess';

const jwt = (scope: string) => `x.${Buffer.from(JSON.stringify({ scope, sub: 'did:plc:a' })).toString('base64url')}.sig`;

describe('accessFromJwt', () => {
  it('reads the kind of password from the token', () => {
    expect(accessFromJwt(jwt('com.atproto.access'))).toBe('full');
    expect(accessFromJwt(jwt('com.atproto.appPassPrivileged'))).toBe('appPasswordPrivileged');
    expect(accessFromJwt(jwt('com.atproto.appPass'))).toBe('appPassword');
  });
  it('a token it cannot read counts as an app password (the safe side)', () => {
    expect(accessFromJwt(undefined)).toBe('appPassword');
    expect(accessFromJwt('not-a-jwt')).toBe('appPassword');
  });
});

describe('canDo (Bluesky server rules)', () => {
  it('main password: everything', () => {
    for (const a of ['handle', 'emailConfirm', 'emailChange', 'twoFactor', 'password', 'appPasswords', 'createAppPassword', 'deactivate', 'delete', 'chat'] as const) {
      expect(canDo('full', a)).toBe(true);
    }
  });
  it('app password: handle, confirming the email, password, seeing app passwords; chats only if allowed', () => {
    expect(canDo('appPassword', 'handle')).toBe(true);
    expect(canDo('appPassword', 'emailConfirm')).toBe(true);
    expect(canDo('appPassword', 'emailChange')).toBe(false);
    expect(canDo('appPassword', 'twoFactor')).toBe(false);
    expect(canDo('appPassword', 'appPasswords')).toBe(true);
    expect(canDo('appPassword', 'createAppPassword')).toBe(false);
    expect(canDo('appPassword', 'deactivate')).toBe(false);
    expect(canDo('appPassword', 'chat')).toBe(false);
    expect(canDo('appPasswordPrivileged', 'chat')).toBe(true);
  });
  it('Sign in with Bluesky: only the password (by email code) and chats', () => {
    expect(canDo('oauth', 'password')).toBe(true);
    expect(canDo('oauth', 'chat')).toBe(true);
    for (const a of ['handle', 'emailConfirm', 'emailChange', 'twoFactor', 'appPasswords', 'createAppPassword', 'deactivate', 'delete'] as const) {
      expect(canDo('oauth', a)).toBe(false);
    }
  });
});
