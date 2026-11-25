import React, { useState } from 'react';
import { Icons } from '../constants';
import { loginToBluesky } from '../services/atp';

interface LoginOverlayProps {
  onLoginSuccess: () => void;
  showClose?: boolean;
  onCancel?: () => void;
}

const LoginOverlay: React.FC<LoginOverlayProps> = ({ onLoginSuccess, showClose, onCancel }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showAppPasswordGuide, setShowAppPasswordGuide] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      await loginToBluesky(identifier, password);
      onLoginSuccess();
    } catch (err: any) {
      setError(
        err?.message || 'Login failed. Check your handle and App Password.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-[250] bg-black flex flex-col items-center justify-center p-8 overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[50%] bg-blue-600/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[50%] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />
      
      {showClose && (
          <button 
            onClick={onCancel}
            className="absolute top-6 right-6 z-[260] p-3 text-gray-500 hover:text-white transition-colors bg-white/5 hover:bg-white/10 rounded-full"
          >
            <Icons.X size={20} />
          </button>
      )}

      <div className="w-full max-w-[380px] sm:max-w-[400px] relative z-10 animate-fade-in flex flex-col items-center justify-center">
        <div className="flex justify-center mb-8">
          <div className="w-20 h-20 bg-blue-600 rounded-[28px] flex items-center justify-center shadow-[0_20px_50px_rgba(37,99,235,0.4),inset_0_2px_2px_rgba(255,255,255,0.4)] transform hover:scale-105 transition-transform duration-500">
            <Icons.Cloud size={40} className="text-white drop-shadow-lg" />
          </div>
        </div>
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black text-white tracking-tighter mb-2">
            SkyReels
          </h1>
          <p className="text-gray-400 font-medium tracking-wide opacity-80 uppercase text-[10px] tracking-[0.2em]">
            Vertical Video for Bluesky
          </p>
        </div>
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
          {error && (
            <div className="text-red-400 text-xs font-bold text-center bg-red-500/10 border border-red-500/20 py-3 px-4 rounded-2xl animate-slide-down">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-white text-black font-black py-4 rounded-2xl hover:bg-gray-200 transition-all disabled:opacity-50 mt-4 shadow-[0_15px_30px_rgba(255,255,255,0.1)] active:scale-[0.98] flex items-center justify-center gap-2"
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
        </form>
        <div className="mt-12 text-center opacity-30">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none tracking-[0.3em]">
            Powered by AT Protocol
          </p>
        </div>
      </div >
    </div >
  );
};

export default LoginOverlay;
