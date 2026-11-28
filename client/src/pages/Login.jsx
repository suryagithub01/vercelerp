import React, { useState } from 'react';
import { ShieldCheck, Stethoscope, Store, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import VeralicaLockup from '../components/VeralicaBrand.jsx';

export default function Login({ onBackToWebsite }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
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

            <h2 className="text-2xl font-bold leading-snug mb-3">
              Dedicated Workspaces for Healthcare & Business Retailers.
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              Sign in to access your isolated workspace with tailored workflows, your own brand logo, GST Tax Invoices & Thermal POS Slips.
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <Stethoscope className="w-4 h-4" /> Healthcare Workspace
                </div>
                <p className="text-slate-300">Patients, Appointments, Custom Printed Rx, Pharmacy Stock & Clinic GST Bills.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <Store className="w-4 h-4" /> Business / Retailer Workspace
                </div>
                <p className="text-slate-300">Products & Stock ERP, Suppliers, Purchase Orders, POS GST Invoices & 80mm Slips.</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="font-bold text-[#06C1A6] flex items-center gap-2 mb-1">
                  <ShieldCheck className="w-4 h-4" /> 100% White-Label Prints
                </div>
                <p className="text-slate-300">Upload your logo & colors so every slip, invoice, and prescription carries only your brand.</p>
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

          <h3 className="text-2xl font-bold text-[#011F4B]">Sign in to your workspace</h3>
          <p className="text-xs text-[#011F4B]/65 mt-1 mb-6">
            Enter your registered email and password to access your panel.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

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
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Password</label>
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
