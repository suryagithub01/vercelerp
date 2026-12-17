import React, { useState } from 'react';
import { ShieldCheck, Stethoscope, Store, ArrowRight, KeyRound, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api.js';
import VeralicaLockup from '../components/VeralicaBrand.jsx';

export default function Login({ onBackToWebsite }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot password state: 'login' | 'forgot' | 'reset'
  const [mode, setMode] = useState('login');
  const [resetEmail, setResetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const res = await api('/auth/forgot-password', {
        method: 'POST',
        body: { email: resetEmail },
      });
      setInfoMsg(res.message);
      setMode('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const res = await api('/auth/reset-password', {
        method: 'POST',
        body: { email: resetEmail, otp, new_password: newPassword },
      });
      setInfoMsg(res.message);
      setEmail(resetEmail);
      setPassword('');
      setOtp('');
      setNewPassword('');
      setMode('login');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] bg-architectural-grid flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid md:grid-cols-5 bg-white rounded-3xl shadow-2xl overflow-hidden border border-[#011F4B]/10">
        {/* Left VERALICA navy brand panel */}
        <div className="md:col-span-2 bg-[#011F4B] bg-architectural-grid-dark text-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="mb-8">
              <VeralicaLockup dark={true} showErpBadge={true} />
            </div>

            <h2 className="text-2xl font-bold leading-snug mb-2">
              Your Workspace, Ready.
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              Sign in to manage daily operations, GST bills, and thermal slips.
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <Stethoscope className="w-4 h-4" /> Healthcare
                </div>
                <p className="text-slate-300">Patients, Appointments, Printed Rx &amp; Pharmacy Stock.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <Store className="w-4 h-4" /> Business &amp; Retail
                </div>
                <p className="text-slate-300">Stock ERP, Suppliers, POS GST Bills &amp; 80mm Slips.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <ShieldCheck className="w-4 h-4" /> 100% White-Label
                </div>
                <p className="text-slate-300">Every print carries only your logo and brand colors.</p>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-white/50 pt-6 border-t border-white/10 mt-6">
            Full CGST/SGST Tax Invoicing + 80mm Thermal Receipt Slips
          </div>
        </div>

        {/* Right panel: Sign In Only */}
        <div className="md:col-span-3 p-5 sm:p-8 flex flex-col justify-center">
          {onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="self-start mb-5 text-xs font-semibold text-[#011F4B] hover:text-[#06C1A6] transition cursor-pointer"
            >
              ← Back to VERALICA ERP Website & Pricing
            </button>
          )}

          <h3 className="text-2xl font-bold text-[#011F4B]">
            {mode === 'login' ? 'Sign in to your workspace' : mode === 'forgot' ? 'Reset your password' : 'Enter verification code'}
          </h3>
          <p className="text-xs text-[#011F4B]/65 mt-1 mb-6">
            {mode === 'login'
              ? 'Enter your registered email and password to access your panel.'
              : mode === 'forgot'
              ? 'Enter your registered email address to receive a 6-digit reset code.'
              : `Enter the 6-digit code sent to ${resetEmail} and choose a new password.`}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600 uppercase">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMsg('');
                      setResetEmail(email);
                      setMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#011F4B] hover:text-[#06C1A6] transition cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white font-semibold uppercase tracking-[0.12em] text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 shadow-[0_12px_28px_-10px_rgba(1,31,75,0.45)]"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Registered Email Address</label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white font-semibold uppercase tracking-[0.12em] text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4 text-[#06C1A6]" />
                {submitting ? 'Sending Code...' : 'Send 6-Digit Reset Code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setMode('login');
                }}
                className="w-full text-xs font-semibold text-slate-500 hover:text-[#011F4B] cursor-pointer"
              >
                ← Back to Sign In
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">6-Digit Code</label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  maxLength={6}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white font-semibold uppercase tracking-[0.12em] text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
              <div className="flex justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="font-semibold text-slate-500 hover:text-[#011F4B] cursor-pointer"
                >
                  Resend Code
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="font-semibold text-slate-500 hover:text-[#011F4B] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

          {onBackToWebsite && (
            <div className="mt-6 pt-5 border-t border-slate-200 text-center text-xs text-slate-500">
              Don&apos;t have a workspace yet?{' '}
              <button
                type="button"
                onClick={onBackToWebsite}
                className="font-bold text-[#011F4B] hover:text-[#06C1A6] underline cursor-pointer"
              >
                Choose a Plan &amp; Subscribe →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
