import React, { useState } from 'react';
import { ArrowRight, Lock, Mail, Phone, User as UserIcon } from 'lucide-react';
import {
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.ts';
import { quickMobileLogin } from '../lib/mobileAuth.ts';
import {
  initSupabaseFromServer,
  isSupabaseConfigured,
  supabaseResetPassword,
  supabaseSignInWithEmail,
  supabaseSignInWithGoogle,
  supabaseSignUpWithEmail,
} from '../lib/supabase.ts';
import { useStore } from '../context/StoreContext.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';

interface AuthPageProps {
  initialMode?: 'login' | 'signup' | 'forgot';
  onSuccess?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = 'login', onSuccess }) => {
  const { navigate, notify } = useStore();
  const [authMethod, setAuthMethod] = useState<'mobile' | 'email'>('mobile');

  // Direct Name + Mobile Number Login State (No OTP)
  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');

  // Email / Admin Auth State
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const finishAuth = () => {
    if (onSuccess) {
      onSuccess();
    } else {
      navigate({ name: 'account', tab: 'profile' });
    }
  };

  const handleQuickMobileLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      await quickMobileLogin(customerName, mobileNumber);
      notify(`Welcome, ${customerName.trim()}!`, 'success');
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign in. Please check details.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await initSupabaseFromServer();
      if (isSupabaseConfigured) {
        const { error } = await supabaseSignInWithGoogle();
        if (error) throw error;
        return;
      }
      await signInWithGoogle();
      notify('Signed in successfully with Google.', 'success');
      finishAuth();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.toLowerCase().includes('provider is not enabled')) {
        setErrorMsg(
          'Google Sign-In is not enabled in your Supabase project yet. Use Name & Mobile Number login instead.',
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      await initSupabaseFromServer();
      if (isSupabaseConfigured) {
        if (mode === 'login') {
          await supabaseSignInWithEmail(email.trim(), password);
          notify('Welcome back to PARIS THE FASHION ZONE.', 'success');
          finishAuth();
        } else if (mode === 'signup') {
          const res = await supabaseSignUpWithEmail(name.trim(), email.trim(), password);
          if (res.session) {
            notify('Account created and signed in!', 'success');
            finishAuth();
          } else {
            setInfoMsg(
              'Account created! Please check your inbox to confirm your email before signing in.',
            );
            notify('Verification email sent to your inbox.', 'success');
          }
        } else {
          await supabaseResetPassword(email.trim());
          setInfoMsg('Password reset link sent to your email address.');
          notify('Password reset email sent.', 'success');
        }
        return;
      }

      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
        notify('Welcome back to PARIS THE FASHION ZONE.', 'success');
        finishAuth();
      } else if (mode === 'signup') {
        await signUpWithEmail(name.trim(), email.trim(), password);
        setInfoMsg(
          'Account created! Please check your inbox to verify your email address before placing orders.',
        );
        notify('Verification email sent to your inbox.', 'success');
      } else {
        await resetPassword(email.trim());
        setInfoMsg('Password reset link sent to your email address.');
        notify('Password reset email sent.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error.';
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password sign-in is disabled on Firebase. Please use Name & Mobile Number login or Continue with Google.',
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-md mx-auto px-4 py-10">
      <div className="bg-white border border-black/10 rounded-2xl p-7 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandLogo variant="dark" size="sm" />
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#111111] pt-2">
            {authMethod === 'mobile'
              ? 'Customer Sign In'
              : mode === 'login'
                ? 'Email Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Reset Password'}
          </h1>
          <p className="text-xs text-[#6B665E]">
            {authMethod === 'mobile'
              ? 'Enter your name and 10-digit mobile number to continue.'
              : 'Sign in with Email or Google for admin & saved profile access.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 font-medium">
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
            {infoMsg}
          </div>
        )}

        {authMethod === 'mobile' ? (
          <form onSubmit={handleQuickMobileLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#55524C]">Full Name</label>
              <div className="flex items-center gap-2 border border-black/15 rounded-lg px-3 py-2.5 focus-within:border-[#B68D40]">
                <UserIcon className="w-4 h-4 text-[#8A847A]" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="flex-1 text-sm bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#55524C]">Mobile Number</label>
              <div className="flex items-center gap-2 border border-black/15 rounded-lg px-3 py-2.5 focus-within:border-[#B68D40]">
                <Phone className="w-4 h-4 text-[#8A847A]" />
                <span className="text-sm font-semibold text-[#55524C] border-r border-black/10 pr-2">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{10}"
                  maxLength={10}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="flex-1 text-sm bg-transparent focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>{loading ? 'Please wait...' : 'Continue to Next Step'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogle()}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg border border-black/15 bg-[#FAF7F2] text-sm font-semibold text-[#111111] hover:bg-[#EFE6D5] transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#55524C]">Full Name</label>
                  <div className="flex items-center gap-2 border border-black/15 rounded-lg px-3 py-2.5">
                    <UserIcon className="w-4 h-4 text-[#8A847A]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="flex-1 text-sm bg-transparent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#55524C]">Email Address</label>
                <div className="flex items-center gap-2 border border-black/15 rounded-lg px-3 py-2.5">
                  <Mail className="w-4 h-4 text-[#8A847A]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 text-sm bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#55524C]">Password</label>
                  <div className="flex items-center gap-2 border border-black/15 rounded-lg px-3 py-2.5">
                    <Lock className="w-4 h-4 text-[#8A847A]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="flex-1 text-sm bg-transparent focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Link'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-[#55524C]">
              {mode === 'login' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMode('signup')}
                    className="font-semibold text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                  >
                    New customer? Sign Up
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="font-semibold text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-black/8 text-center">
          <button
            type="button"
            onClick={() => {
              setAuthMethod((m) => (m === 'mobile' ? 'email' : 'mobile'));
              setErrorMsg('');
              setInfoMsg('');
            }}
            className="text-xs font-medium text-[#6B665E] hover:text-[#111111] cursor-pointer"
          >
            {authMethod === 'mobile'
              ? 'Store Owner / Email & Google Sign In →'
              : '← Back to Name & Mobile Sign In'}
          </button>
        </div>
      </div>
    </main>
  );
};
