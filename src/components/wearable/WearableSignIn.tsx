import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  Watch,
} from 'lucide-react';
import { ASSETS } from '../../assets/images';
import { useAuth } from '../../context/AuthContext';
import { markWearableAuthReturn } from '../../services/wearableAuthReturn';

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-white/70 border border-stone-300 focus:border-teal-500 focus:outline-none text-sm text-stone-900 placeholder-stone-400 transition-colors dark:bg-stone-900/80 dark:border-white/15 dark:focus:border-teal-400 dark:text-white dark:placeholder-stone-500';

/**
 * Compact sign-in/pair screen shown on `/wearable` when there is no session.
 * Sized to fill small watch viewports and center nicely on large previews.
 */
export const WearableSignIn: React.FC = () => {
  const {
    loginWithEmail,
    signUpWithEmail,
    loginWithGoogle,
    isLoading,
    isSupabaseLive,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!authError) return;
    setError(authError);
    clearAuthError();
  }, [authError, clearAuthError]);

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    markWearableAuthReturn();
    const res = await loginWithGoogle();
    if (!res.success && res.error) {
      setError(res.error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Enter your email and password to continue.');
      return;
    }

    if (mode === 'signup') {
      const res = await signUpWithEmail(cleanEmail, password, name, 'bisaya');
      if (res.success) {
        if (res.message) {
          setNotice(res.message);
        }
        // No session yet (email confirmation pending) — stay on this screen.
      } else {
        setError(res.error || 'Account creation failed.');
      }
      return;
    }

    const res = await loginWithEmail(cleanEmail, password);
    if (!res.success) {
      setError(res.error || 'Invalid email or password.');
    }
    // On success the AuthProvider session update re-renders App, which swaps
    // this screen for the wearable home — no navigation needed.
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#04121c] p-4 overflow-y-auto">
      <div className="w-full max-w-xs rounded-3xl border border-white/10 bg-[#0a1a2b]/90 p-5 shadow-2xl backdrop-blur space-y-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="w-11 h-11 rounded-2xl overflow-hidden border border-teal-500/30 bg-teal-950/60 p-0.5">
            <img
              src={ASSETS.logo}
              alt="SultiAI logo"
              className="w-full h-full object-cover rounded-xl"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Watch className="w-4 h-4 text-teal-400" />
            <span className="font-display font-black tracking-tight text-white text-base leading-none">
              Sulti<span className="text-teal-400">AI</span> Watch
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            {mode === 'login'
              ? 'Sign in to pair this watch with your account.'
              : 'Create an account to pair this watch.'}
          </p>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            <span className="leading-snug">{error}</span>
          </div>
        )}
        {notice && (
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] leading-snug">
            {notice}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={isLoading}
          className="w-full py-2.5 px-3 rounded-xl bg-white text-stone-900 text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 12 2.18 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
            or email
          </span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {mode === 'signup' && (
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                className={`${inputCls} pl-9`}
              />
            </div>
          )}
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              autoComplete="email"
              className={`${inputCls} pl-9`}
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className={`${inputCls} pl-9 pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-400">
          {mode === 'login' ? 'New to SultiAI? ' : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError(null);
              setNotice(null);
            }}
            className="font-bold text-teal-400 hover:text-teal-300"
          >
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </button>
        </p>

        <p className="text-center text-[9px] text-slate-600">
          {isSupabaseLive ? 'Secured by SultiAI' : 'Auth unavailable'}
        </p>
      </div>
    </div>
  );
};
