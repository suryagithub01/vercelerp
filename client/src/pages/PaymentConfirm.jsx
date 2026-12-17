import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import VeralicaLockup from '../components/VeralicaBrand.jsx';

export default function PaymentConfirm({ token, onDone }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    api(`/auth/payment-request/${encodeURIComponent(token)}`)
      .then((res) => setInfo(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api(`/auth/payment-confirm/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: { payment_ref: paymentRef, notes },
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] bg-architectural-grid flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#011F4B]/10 overflow-hidden">
        <div className="bg-[#011F4B] text-white p-6">
          <VeralicaLockup dark={true} showErpBadge={true} />
          <h1 className="text-xl font-bold mt-4 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#06C1A6]" />
            Submit Payment Confirmation
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Enter your UPI Transaction ID / UTR / Bank Reference so our team can verify and email your login credentials.
          </p>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="text-sm text-slate-500 py-8 text-center">Loading payment request...</div>
          ) : error && !info ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          ) : successMsg ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-[#011F4B]">Payment Confirmation Received</h2>
              <p className="text-sm text-slate-600">{successMsg}</p>
              <button
                type="button"
                onClick={onDone}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#011F4B] text-white text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Back to VERALICA ERP
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Workspace</span>
                  <span className="font-bold text-[#011F4B]">{info.name} ({info.code})</span>
                </div>
                <div className="flex justify-between items-center mt-1.5">
                  <span className="text-slate-500">Plan</span>
                  <span className="font-semibold">{info.plan} · {info.billing_cycle}</span>
                </div>
                <div className="flex justify-between items-center mt-1.5">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-extrabold text-emerald-700 text-base">
                    {info.currency_symbol || '₹'}{Number(info.package_price || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Transaction ID / UTR Reference *
                </label>
                <input
                  type="text"
                  required
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. UTR412890123456 / UPI Ref"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Payment Mode / Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Paid via Google Pay / NEFT"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#011F4B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white font-semibold uppercase tracking-[0.1em] text-xs cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Payment Confirmation'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
