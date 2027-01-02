import React, { useState } from 'react';
import AppLogo from './AppLogo';
import { Icons } from '../../constants';
import { loginToBluesky, blueskySignInAvailable, signInWithBluesky, logout } from '../../services/atp';
import { activateAccount } from '../../services/account';
import type { ErrorLike } from '../../types';

/** Bluesky's butterfly (its public logo, as atproto apps use it on their sign-in buttons). */
export const BlueskyButterfly: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size * 530 / 600} viewBox="0 0 600 530" fill="currentColor" aria-hidden="true">
    <path d="m135.72 44.03c66.496 49.921 138.02 151.14 164.28 205.46 26.262-54.316 97.782-155.54 164.28-205.46 47.98-36.021 125.72-63.892 125.72 24.795 0 17.712-10.155 148.79-16.111 170.07-20.703 73.984-96.144 92.854-163.25 81.433 117.3 19.964 147.14 86.092 82.697 152.22-122.39 125.59-175.91-31.511-189.63-71.766-2.514-7.3797-3.6904-10.832-3.7077-7.8964-0.0174-2.9357-1.1937 0.51669-3.7077 7.8964-13.714 40.255-67.233 197.36-189.63 71.766-64.444-66.128-34.605-132.26 82.697-152.22-67.108 11.421-142.55-7.4491-163.25-81.433-5.9562-21.282-16.111-152.36-16.111-170.07 0-88.687 77.742-60.816 125.72-24.795z" />
  </svg>
);

interface LoginOverlayProps {
  onLoginSuccess: () => void;
}

const LoginOverlay: React.FC<LoginOverlayProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  // Two-factor sign-in (Settings → Two-Factor Authentication): Bluesky emails a code after the password.
  const [codeNeeded, setCodeNeeded] = useState(false);
  const [code, setCode] = useState('');
  // Signed in to a deactivated account: it can be turned back on here (owner 2026-12-19).
  const [deactivated, setDeactivated] = useState<{ did: string; handle: string } | null>(null);
  const [isReactivating, setIsReactivating] = useState(false);
  const [showAppPasswordGuide, setShowAppPasswordGuide] = useState(false);
  // "Sign in with Bluesky" (OAuth, services/oauth.ts): only where Bluesky can send the browser back to the app.
  const [canUseBluesky] = useState(blueskySignInAvailable);
  const [isGoingToBluesky, setIsGoingToBluesky] = useState(false);

  // Leaves for Bluesky's own sign-in page; the app opens again signed in when it comes back.
  const handleBlueskySignIn = async () => {
    setIsGoingToBluesky(true);
    setError('');
    try {
      await signInWithBluesky();
    } catch (e) {
      const err = e as ErrorLike;
      setError(err?.message || 'Could not open Bluesky sign-in. Try again.');
    } finally {
      setIsGoingToBluesky(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const res = await loginToBluesky(identifier, password, codeNeeded ? code.trim() : undefined);
      if (res?.data && res.data.active === false) {
        setDeactivated({ did: res.data.did, handle: res.data.handle });
        return;
      }
      onLoginSuccess();
    } catch (e) {
      const err = e as ErrorLike;
      if (err?.error === 'AuthFactorTokenRequired') {
        setCodeNeeded(true);
        setError(codeNeeded ? 'That code didn\'t work. Check the email and try again.' : 'Bluesky emailed you a sign-in code. Type it below.');
        return;
      }
      setError(
        err?.message || 'Login failed. Check your handle and App Password.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const reactivate = async () => {
    setIsReactivating(true);
    setError('');
    try {
      await activateAccount();
      onLoginSuccess();
    } catch {
      setError('Couldn\'t reactivate it here. Sign in with your main password (not an app password), or reactivate it on bsky.app.');
    } finally {
      setIsReactivating(false);
    }
  };
  const cancelDeactivated = async () => {
    if (deactivated) await logout(deactivated.did);
    window.location.reload();
  };

  return (
    <div data-keeps-tab className="absolute inset-0 z-[250] bg-black flex flex-col items-center justify-center p-8 overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[50%] bg-blue-600/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[50%] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />
      

      <div className="w-full max-w-[380px] sm:max-w-[400px] relative z-10 animate-fade-in flex flex-col items-center justify-center">
        <div className="flex justify-center mb-8">
          <AppLogo size={80} style={{ boxShadow: '0 20px 50px rgba(79,70,229,0.45), inset 0 1px 1px rgba(255,255,255,0.35)' }} className="transform hover:scale-105 transition-transform duration-500" />
        </div>
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black text-white tracking-tighter mb-2">
            SkyReels
          </h1>
          <p className="text-gray-400 font-medium tracking-wide opacity-80 uppercase text-[10px]">
            Vertical Video for Bluesky
          </p>
        </div>
        {deactivated ? (
          <div data-login-deactivated className="w-full flex flex-col items-center text-center gap-3 p-6 rounded-[22px] bg-zinc-900/70 border border-white/10">
            <div className="w-12 h-12 rounded-full bg-white/10 text-gray-300 flex items-center justify-center"><Icons.Moon size={20} /></div>
            <h2 className="text-[17px] font-black text-white">@{deactivated.handle} is deactivated</h2>
            <p className="text-[12.5px] text-gray-400 leading-snug">Its profile and posts are hidden. Reactivate it to use it again.</p>
            {error && <p className="text-red-400 text-xs font-bold">{error}</p>}
            <button onClick={reactivate} disabled={isReactivating} className="w-full h-12 rounded-2xl bg-white text-black font-black disabled:opacity-50">{isReactivating ? 'Reactivating…' : 'Reactivate'}</button>
            <button onClick={cancelDeactivated} className="text-[12px] font-bold text-gray-500 hover:text-gray-300">Not now</button>
          </div>
        ) : (
        <form onSubmit={handleLogin} className="space-y-4 w-full">
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em] ml-4">
              Protocol Handle
            </label>
            <div className="relative group">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-blue-400 transition-colors">
                <Icons.AtSign size={18} />
              </div>
              <input
                type="text"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                placeholder="alice.bsky.social"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-white placeholder-gray-600 focus:border-blue-500/50 focus:bg-white/10 focus:outline-none transition-all duration-300 font-medium"
              />
            </div>
          </div>
          <div className="space-y-1.5 relative">
            <div className="flex justify-between items-center ml-4 mr-2">
              <label className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">
                App Password
              </label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAppPasswordGuide(!showAppPasswordGuide)}
                  className={`transition-all p-1.5 rounded-full ${showAppPasswordGuide ? 'text-blue-400 bg-blue-500/10' : 'text-gray-500 hover:text-white hover:bg-white/5'}`}
                >
                  <Icons.Info size={14} />
                </button>
                {showAppPasswordGuide && (
                  <div className="absolute right-0 top-full mt-2 w-72 bg-[#121212]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-4 z-50 animate-fade-in origin-top-right">
                    <div className="flex justify-between items-center mb-2">
                      <h3 className="text-xs font-bold text-white tracking-wide">Secure Login</h3>
                      <button type="button" onClick={() => setShowAppPasswordGuide(false)} className="text-gray-500 hover:text-white transition-colors">
                        <Icons.X size={12} strokeWidth={3} />
                      </button>
                    </div>
                    <p className="text-[10.5px] text-gray-400 font-medium leading-relaxed mb-3">
                      SkyReels requires an App Password from your Bluesky account. This keeps your main password safely isolated.
                    </p>
                    <div className="space-y-2.5">
                      <div className="flex gap-2.5 items-start">
                        <div className="w-4 h-4 rounded bg-blue-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <span className="text-[9px] font-black text-blue-400">1</span>
                        </div>
                        <div className="text-[11px] text-gray-300 font-medium leading-snug">
                          Open Bluesky App or <a href="https://bsky.app" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">bsky.app</a>
                        </div>
                      </div>
                      <div className="flex gap-2.5 items-start">
                        <div className="w-4 h-4 rounded bg-blue-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <span className="text-[9px] font-black text-blue-400">2</span>
                        </div>
                        <div className="text-[11px] text-gray-300 font-medium leading-snug">
                          Go to <strong className="text-white">Settings</strong> {'>'} <strong className="text-white">Advanced</strong> {'>'} <strong className="text-white">App Passwords</strong>
                        </div>
                      </div>
                      <div className="flex gap-2.5 items-start">
                        <div className="w-4 h-4 rounded bg-blue-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <span className="text-[9px] font-black text-blue-400">3</span>
                        </div>
                        <div className="text-[11px] text-gray-300 font-medium leading-snug">
                          Click <strong className="text-white">Add App Password</strong>, name it "SkyReels", and paste it here
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="relative group">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-blue-400 transition-colors">
                <Icons.Lock size={18} />
              </div>
              <input
                type="password"
                placeholder="•••• •••• •••• ••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-white placeholder-gray-600 focus:border-blue-500/50 focus:bg-white/10 focus:outline-none transition-all duration-300 font-mono"
              />
            </div>
          </div>
          {codeNeeded && (
            <div className="relative group">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-blue-400 transition-colors">
                <Icons.KeyRound size={18} />
              </div>
              <input
                type="text"
                aria-label="Sign-in code from the email"
                placeholder="XXXXX-XXXXX"
                autoCapitalize="characters"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-white placeholder-gray-600 focus:border-blue-500/50 focus:bg-white/10 focus:outline-none transition-all duration-300 font-mono"
              />
            </div>
          )}
          {error && (
            <div className="text-red-400 text-xs font-bold text-center bg-red-500/10 border border-red-500/20 py-3 px-4 rounded-2xl animate-slide-down">
              {error}
            </div>
          )}
          {/* Option C (owner 2026-12-14, docs/history/design/login/option-C.png): Bluesky's butterfly beside Sign In. */}
          <div className="flex gap-2.5 mt-4">
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 min-w-0 bg-white text-black font-black py-4 rounded-2xl hover:bg-gray-200 transition-all disabled:opacity-50 shadow-[0_15px_30px_rgba(255,255,255,0.1)] active:scale-[0.98] flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Icons.Loader2 size={20} className="animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
            {canUseBluesky && (
              <button
                type="button"
                onClick={handleBlueskySignIn}
                disabled={isGoingToBluesky}
                aria-label="Sign in with Bluesky"
                title="Sign in with Bluesky"
                className="w-14 self-stretch flex-shrink-0 rounded-2xl bg-[#0085ff] text-white flex items-center justify-center shadow-[0_10px_24px_rgba(0,133,255,0.35)] hover:bg-[#1a91ff] transition-all disabled:opacity-50 active:scale-[0.98]"
              >
                {isGoingToBluesky ? <Icons.Loader2 size={22} className="animate-spin" /> : <BlueskyButterfly size={24} />}
              </button>
            )}
          </div>
        </form>
        )}
        <div className="mt-12 text-center opacity-30">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">
            Powered by AT Protocol
          </p>
        </div>
      </div >
    </div >
  );
};

export default LoginOverlay;
