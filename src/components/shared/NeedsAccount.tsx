import React from 'react';
import { isSignedOut } from '../../services/atp';
import { askToSignIn, OFF_CLASS, type SignInReason } from '../../services/signIn';
import type { Post } from '../../types';

/**
 * Something that can't be used without an account (docs/specs/signed-out.md): then it is grey and a tap on it, the keyboard's
 * too, only asks to sign in. With an account it isn't there at all. `bright`: not grey (Follow, Save… on a page).
 * `inRow`: among others in a row or a grid, where it must not make a box of its own.
 */
export const NeedsAccount: React.FC<{ reason: SignInReason; post?: Post | null; name?: string; bright?: boolean; inRow?: boolean; children: React.ReactNode }> = ({ reason, post, name, bright, inRow, children }) => {
    if (!isSignedOut()) return <>{children}</>;
    return (
        <div
            data-needs-account={reason}
            className={inRow ? `contents ${bright ? '' : '*:opacity-[.33]'}` : bright ? '' : OFF_CLASS}
            onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); askToSignIn(reason, { post, name }); }}
        >
            {children}
        </div>
    );
};
