import React, { useState } from 'react';
import AppLogo from './AppLogo';
import { BlueskyButterfly } from './LoginOverlay';
import { SheetGrip } from '../shared/SheetGrip';
import { Icons } from '../../constants';
import { useTargetSheet } from '../../hooks/useTargetSheet';
import { useInFront } from '../../hooks/useInFront';
import { askToSignIn, closeSignIn, useSignInAsk } from '../../services/signIn';
import { blueskySignInAvailable, signInWithBluesky } from '../../services/atp';
import type { ErrorLike } from '../../types';

/*
 * The app without an account (docs/specs/signed-out.md; design docs/history/design/signed-out/): the logo that stands for
 * the bell and the account card, the box in the menus and the drawer that asks to sign in.
 */

export const RoundLogo: React.FC<{ size: number }> = ({ size }) => <AppLogo size={size} style={{ borderRadius: 999 }} />;

const CreateAccount: React.FC<{ className?: string }> = ({ className = '' }) => (
    <a href="https://bsky.app" target="_blank" rel="noopener noreferrer" className={className}>Create an account</a>
);

/** In the menus, over Settings. */
export const SignInBox: React.FC = () => (
    <div data-sign-in-box className="p-3.5 rounded-[20px] bg-white/5 border border-white/10 text-white">
        <div className="text-[13.5px] font-extrabold">Use your Bluesky account</div>
        <div className="text-[11.5px] leading-4 text-zinc-400 mt-[3px] mb-3">Like, comment, follow people and see your own feeds.</div>
        <button onClick={() => askToSignIn()} className="w-full h-10 rounded-[14px] bg-white text-black text-[13px] font-extrabold hover:bg-zinc-200 active:scale-[0.98] transition">Sign in</button>
        <CreateAccount className="block text-center text-[12px] font-bold text-zinc-300 hover:text-white mt-[11px]" />
    </div>
);

/** What an action asks for without an account (`requireAccount`): up from the bottom on a phone, in the middle on a big screen. */
export const SignInDrawer: React.FC<{ onUseAppPassword: () => void }> = ({ onUseAppPassword }) => {
    const ask = useSignInAsk();
    const [isLeaving, setIsLeaving] = useState(false);
    const [error, setError] = useState('');
    const [canUseBluesky] = useState(blueskySignInAvailable);
    const close = () => closeSignIn();
    const { shown, isOpen, isAnimating, sheetRef } = useTargetSheet('signIn', ask, close, { onShow: () => { setError(''); setIsLeaving(false); } });
    useInFront(isOpen);
    if (!shown) return null;

    const withBluesky = async () => {
        setIsLeaving(true);
        setError('');
        try { await signInWithBluesky(); } catch (e) { setError((e as ErrorLike)?.message || 'Could not open Bluesky sign-in. Try again.'); } finally { setIsLeaving(false); }
    };
    return (
        <div className="sheet-place absolute inset-0 z-[960] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={shown.title}
                data-sign-in
                className={`sheet w-full md:max-w-md desk:max-w-[400px] bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[36px] desk:rounded-[32px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] text-white transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <SheetGrip space={24} />
                <div className="px-6 pt-3 desk:pt-[30px] pb-[calc(24px+var(--sab))] flex flex-col items-center text-center">
                    <RoundLogo size={54} />
                    <h2 className="text-[20px] font-black tracking-tight mt-3.5">{shown.title}</h2>
                    <p className="text-[13px] leading-[18px] text-zinc-400 max-w-[290px] mt-1.5 mb-5">{shown.text}</p>
                    {error && <p role="alert" className="text-[12px] font-bold text-red-400 mb-3">{error}</p>}
                    {canUseBluesky && (
                        <button onClick={withBluesky} disabled={isLeaving} className="w-full h-[50px] mb-2.5 rounded-[17px] bg-[#0085ff] hover:bg-[#1a91ff] text-white text-[14.5px] font-extrabold flex items-center justify-center gap-2.5 active:scale-[0.98] transition disabled:opacity-50">
                            {isLeaving ? <Icons.Loader2 size={20} className="animate-spin" /> : <BlueskyButterfly size={20} />}Sign in with Bluesky
                        </button>
                    )}
                    <button onClick={() => { closeSignIn(true); onUseAppPassword(); }} className={`w-full h-[50px] rounded-[17px] text-[14px] font-extrabold flex items-center justify-center gap-2.5 active:scale-[0.98] transition ${canUseBluesky ? 'bg-white/[0.07] border border-white/10 hover:bg-white/15' : 'bg-white text-black hover:bg-zinc-200'}`}>
                        <Icons.KeyRound size={17} />Use an app password
                    </button>
                    <p className="text-[12.5px] text-zinc-400 mt-[18px]">New to Bluesky? <CreateAccount className="font-extrabold text-white hover:underline" /></p>
                </div>
            </div>
        </div>
    );
};
