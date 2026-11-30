import React, { useEffect, useState } from 'react';
import { Plus, Printer, Receipt, IndianRupee, Trash2, MessageCircle, RotateCcw, ScanBarcode, BookOpen } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PrintInvoice from '../components/PrintInvoice.jsx';
import { openWhatsApp, buildInvoiceMessage } from '../utils/whatsapp.js';

export default function Invoices({ draftFromRx, clearDraftFromRx }) {
  const { user, workspace, settings } = useAuth();
  const cur = settings.currency_symbol || '₹';
  const isHc = workspace?.category === 'healthcare';
  const canDelete = user?.permissions?.can_delete !== false;

  const [viewMode, setViewMode] = useState('bills'); // 'bills' | 'khata'
  const [invoices, setInvoices] = useState(() => getCachedApi('/invoices') || []);
  const [khata, setKhata] = useState(() => getCachedApi('/invoices/khata') || { totals: { total_billed: 0, total_paid: 0, total_due: 0, accounts_with_due: 0 }, accounts: [] });
  const [patients, setPatients] = useState(() => getCachedApi('/patients') || []);
  const [inventory, setInventory] = useState(() => getCachedApi('/inventory') || getCachedApi('/inventory?') || []);
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [printState, setPrintState] = useState({ invoice: null, mode: 'invoice' });
  const [payInv, setPayInv] = useState(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');
  const [returnInv, setReturnInv] = useState(null);
  const [returnAmount, setReturnAmount] = useState(0);
  const [returnRestock, setReturnRestock] = useState(true);
  const [returnReason, setReturnReason] = useState('Customer / Patient Return');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanMsg, setScanMsg] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    patient_id: '',
    customer_name: '',
    customer_phone: '',
    customer_gstin: '',
    prescription_id: null,
    discount: 0,
    paid_amount: '',
    payment_method: 'UPI',
    notes: '',
    items: [{ inventory_id: '', description: '', hsn_code: '', quantity: 1, unit_price: 0, gst_rate: 12 }],
  });

  const load = async (st = statusFilter) => {
    const reqs = [
      api(`/invoices${st !== 'all' ? `?status=${st}` : ''}`),
      api('/inventory'),
      api('/invoices/khata'),
      isHc ? api('/patients') : Promise.resolve([]),
    ];
    const [invs, inv, kh, pats] = await Promise.all(reqs);
    setInvoices(invs);
    setInventory(inv);
    setKhata(kh);
    setPatients(pats);
  };

  useEffect(() => {
    load();
  }, [workspace?.id]);

  useEffect(() => {
    if (draftFromRx && isHc) {
      const fee = Number(settings.default_consultation_fee) || 500;
      const lines = [
        { inventory_id: '', description: `OPD Consultation — ${draftFromRx.doctor_name}`, hsn_code: '999312', quantity: 1, unit_price: fee, gst_rate: 0 },
        ...(draftFromRx.items || []).map((it) => ({
          inventory_id: it.inventory_id ? String(it.inventory_id) : '',
          description: it.medicine_name,
          hsn_code: '3004',
          quantity: it.quantity,
          unit_price: Number(it.selling_price) || 0,
          gst_rate: Number(it.gst_rate) || 0,
        })),
      ];
      setForm({
        patient_id: String(draftFromRx.patient_id),
        customer_name: draftFromRx.patient_name,
        customer_phone: draftFromRx.patient_phone || '',
        customer_gstin: '',
        prescription_id: draftFromRx.id,
        discount: 0,
        paid_amount: '',
        payment_method: 'UPI',
        notes: `Linked to ${draftFromRx.rx_number}`,
        items: lines,
      });
      setModalOpen(true);
      clearDraftFromRx();
    }
  }, [draftFromRx]);

  const totals = form.items.reduce(
    (acc, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
      const tax = (base * (Number(it.gst_rate) || 0)) / 100;
      return { sub: acc.sub + base, tax: acc.tax + tax };
    },
    { sub: 0, tax: 0 }
  );
  const grandTotal = Math.max(0, totals.sub + totals.tax - (Number(form.discount) || 0));

  const updateLine = (idx, patch) => {
    setForm((f) => {
      const next = [...f.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...f, items: next };
    });
  };

  const handleCreate = async (e, openMode = 'invoice') => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        patient_id: isHc && form.patient_id ? Number(form.patient_id) : null,
        paid_amount: form.paid_amount === '' ? grandTotal : Number(form.paid_amount),
      };
      const created = await api('/invoices', { method: 'POST', body: payload });
      setModalOpen(false);
      await load();
      setPrintState({ invoice: created, mode: openMode });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleBarcodeScan = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const match = inventory.find(
      (x) => (x.barcode && x.barcode.toLowerCase() === code) || (x.sku && x.sku.toLowerCase() === code)
    );
    if (!match) {
      setScanMsg(`No item found for "${barcodeInput.trim()}"`);
      setTimeout(() => setScanMsg(''), 2500);
      return;
    }
    setForm((f) => {
      const idx = f.items.findIndex((it) => String(it.inventory_id) === String(match.id));
      if (idx >= 0) {
        const next = [...f.items];
        next[idx] = { ...next[idx], quantity: Number(next[idx].quantity || 0) + 1 };
        return { ...f, items: next };
      }
      const newLine = {
        inventory_id: String(match.id),
        description: match.name,
        hsn_code: '',
        quantity: 1,
        unit_price: Number(match.selling_price) || 0,
        gst_rate: Number(match.gst_rate) || 0,
      };
      // Replace single blank line if present
      if (f.items.length === 1 && !f.items[0].description && !f.items[0].inventory_id) {
        return { ...f, items: [newLine] };
      }
      return { ...f, items: [...f.items, newLine] };
    });
    setScanMsg(`Added: ${match.name}`);
    setBarcodeInput('');
    setTimeout(() => setScanMsg(''), 2000);
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    await api(`/invoices/${payInv.id}/payment`, {
      method: 'POST',
      body: { amount: Number(payAmount), payment_method: payMethod, note: payNote },
    });
    setPayInv(null);
    setPayNote('');
    await load();
  };

  const handleReturn = async (e) => {
    e.preventDefault();
    await api(`/invoices/${returnInv.id}/return`, {
      method: 'POST',
      body: {
        refund_amount: Number(returnAmount),
        restock: returnRestock,
        reason: returnReason,
      },
    });
    setReturnInv(null);
    await load();
  };

  const handleDelete = async (inv) => {
    if (!window.confirm(`Delete invoice ${inv.invoice_number}?`)) return;
    await api(`/invoices/${inv.id}`, { method: 'DELETE' });
    await load();
  };

  const canGst = workspace?.features?.gst_invoicing !== false;
  const canSlip = workspace?.features?.pos_slip !== false;
  const canWhatsApp = workspace?.features?.whatsapp_alerts !== false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isHc ? 'Clinic Billing, GST Invoices & Slips' : 'POS Billing, GST Invoices & Thermal Slips'}
          </h1>
          <p className="text-sm text-slate-500">
            Generate full CGST/SGST tax invoices and 80mm POS receipt slips with automatic stock deduction
          </p>
        </div>
        <button
          onClick={() => {
            setError('');
            setForm({
              patient_id: '',
              customer_name: '',
              customer_phone: '',
              customer_gstin: '',
              prescription_id: null,
              discount: 0,
              paid_amount: '',
              payment_method: 'UPI',
              notes: '',
              items: [
                isHc
                  ? { inventory_id: '', description: 'OPD Consultation Fee', hsn_code: '999312', quantity: 1, unit_price: Number(settings.default_consultation_fee) || 500, gst_rate: 0 }
                  : { inventory_id: '', description: '', hsn_code: '', quantity: 1, unit_price: 0, gst_rate: 18 },
              ],
            });
            setModalOpen(true);
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold cursor-pointer ${
            isHc ? 'bg-teal-600 hover:bg-teal-700' : 'bg-indigo-600 hover:bg-indigo-700'
          }`}
        >
          <Plus className="w-4 h-4" /> New GST Bill / Slip
        </button>
      </div>

      {/* View Switcher + Status filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl">
          <button
            onClick={() => setViewMode('bills')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'bills' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" /> Invoices & Slips
          </button>
          <button
            onClick={() => setViewMode('khata')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'khata' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Khata / Due Ledger
            {khata.totals?.accounts_with_due > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px]">
                {khata.totals.accounts_with_due}
              </span>
            )}
          </button>
        </div>

        {viewMode === 'bills' && (
          <div className="flex gap-2">
            {[
              { k: 'all', label: 'All Bills' },
              { k: 'paid', label: 'Paid' },
              { k: 'partial', label: 'Partial' },
              { k: 'unpaid', label: 'Unpaid' },
            ].map((f) => (
              <button
                key={f.k}
                onClick={() => {
                  setStatusFilter(f.k);
                  load(f.k);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  statusFilter === f.k ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === 'khata' ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 uppercase">Total Billed</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{cur}{Number(khata.totals?.total_billed || 0).toLocaleString()}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 uppercase">Total Collected</div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">{cur}{Number(khata.totals?.total_paid || 0).toLocaleString()}</div>
            </div>
            <div className="bg-white rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
              <div className="text-xs font-semibold text-rose-700 uppercase">Pending Khata Due</div>
              <div className="text-2xl font-extrabold text-rose-700 mt-1">{cur}{Number(khata.totals?.total_due || 0).toLocaleString()}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{isHc ? 'Patient' : 'Customer'}</th>
                    <th className="px-4 py-3 text-right">Bills</th>
                    <th className="px-4 py-3 text-right">Total Billed</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Pending Due</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(khata.accounts || []).map((acc) => {
                    const pendingInv = acc.invoices.find((i) => i.due_amount > 0.01);
                    return (
                      <tr key={acc.key} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{acc.customer_name}</div>
                          <div className="text-xs text-slate-400">{acc.customer_phone || 'No phone'}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-600">{acc.invoice_count}</td>
                        <td className="px-4 py-3.5 text-right text-slate-700">{cur}{acc.total_billed.toFixed(2)}</td>
                        <td className="px-4 py-3.5 text-right text-emerald-700 font-semibold">{cur}{acc.total_paid.toFixed(2)}</td>
                        <td className="px-4 py-3.5 text-right font-extrabold">
                          <span className={acc.total_due > 0.01 ? 'text-rose-600' : 'text-emerald-600'}>
                            {cur}{acc.total_due.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {pendingInv && (
                              <button
                                onClick={() => {
                                  setPayInv(pendingInv);
                                  setPayAmount(pendingInv.due_amount);
                                  setPayNote('Khata settlement');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <IndianRupee className="w-3.5 h-3.5" /> Settle
                              </button>
                            )}
                            {canWhatsApp && acc.total_due > 0.01 && (
                              <button
                                onClick={() => {
                                  const msg = `Namaste ${acc.customer_name},\n\nThis is a friendly reminder from *${settings.business_name}*.\nYour current pending balance (Khata Due) is *${cur}${acc.total_due.toFixed(2)}* across ${acc.pending_count} pending bill(s).${settings.upi_id ? `\n\nPay easily via UPI: *${settings.upi_id}*` : ''}\n\nThank you!`;
                                  openWhatsApp(acc.customer_phone, msg);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> Remind Due
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {(khata.accounts || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                        No Khata accounts yet. Create bills with partial or unpaid amounts to track dues here.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">{isHc ? 'Patient' : 'Customer / Buyer'}</th>
                <th className="px-4 py-3 text-right">Subtotal</th>
                <th className="px-4 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Print & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <div className="font-mono font-bold text-slate-900 text-xs">{inv.invoice_number}</div>
                    <div className="text-[11px] text-slate-400">{new Date(inv.created_at).toLocaleDateString()}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900">{inv.customer_name}</div>
                    <div className="text-xs text-slate-400">
                      {inv.customer_phone || '—'} {inv.customer_gstin ? `• GSTIN: ${inv.customer_gstin}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-600">
                    {cur}
                    {Number(inv.subtotal).toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-600">
                    {cur}
                    {Number(inv.tax_total).toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                    {cur}
                    {Number(inv.grand_total).toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        inv.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-700'
                          : inv.status === 'partial'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {inv.status !== 'paid' && (
                        <button
                          onClick={() => {
                            setPayInv(inv);
                            setPayAmount(Number((inv.grand_total - inv.paid_amount).toFixed(2)));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <IndianRupee className="w-3.5 h-3.5" /> Pay
                        </button>
                      )}
                      {canWhatsApp && (
                        <button
                          onClick={() =>
                            openWhatsApp(
                              inv.customer_phone,
                              buildInvoiceMessage(inv, settings, inv.status !== 'paid')
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          title={inv.status !== 'paid' ? 'Send Payment Reminder on WhatsApp' : 'Send Slip / GST Bill on WhatsApp'}
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> {inv.status !== 'paid' ? 'Remind' : 'WhatsApp'}
                        </button>
                      )}
                      {canGst && (
                        <button
                          onClick={() => setPrintState({ invoice: inv, mode: 'invoice' })}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> GST Invoice
                        </button>
                      )}
                      {canSlip && (
                        <button
                          onClick={() => setPrintState({ invoice: inv, mode: 'slip' })}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" /> Slip
                        </button>
                      )}
                      {inv.return_status !== 'full' && (
                        <button
                          onClick={() => {
                            const maxRet = Math.max(0, Number(inv.grand_total) - Number(inv.returned_amount || 0));
                            setReturnInv(inv);
                            setReturnAmount(Number(maxRet.toFixed(2)));
                            setReturnRestock(true);
                            setReturnReason('Sales Return / Credit Note');
                          }}
                          className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 cursor-pointer"
                          title="Sales Return / Credit Note"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(inv)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete Invoice"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No invoices yet. Click "New GST Bill / Slip" to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Create Invoice Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create GST Invoice / POS Slip" maxWidth="max-w-4xl">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={(e) => handleCreate(e, 'invoice')} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            {isHc ? (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Select Patient (Optional)</label>
                <select
                  value={form.patient_id}
                  onChange={(e) => {
                    const p = patients.find((x) => String(x.id) === e.target.value);
                    setForm({
                      ...form,
                      patient_id: e.target.value,
                      customer_name: p ? p.name : form.customer_name,
                      customer_phone: p ? p.phone : form.customer_phone,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">-- Walk-in Patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patient_code})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Buyer GSTIN (Optional B2B)</label>
                <input
                  value={form.customer_gstin}
                  onChange={(e) => setForm({ ...form, customer_gstin: e.target.value })}
                  placeholder="29AABCT1234R1Z5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {isHc ? 'Patient Name *' : 'Customer / Business Name *'}
              </label>
              <input
                required
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                placeholder={isHc ? 'Patient name' : 'Walk-in / Buyer name'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            {/* Barcode / SKU Quick-Scan Bar */}
            <div className="flex flex-wrap items-center gap-2 mb-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl px-3 py-2">
              <ScanBarcode className="w-4 h-4 text-indigo-600 shrink-0" />
              <input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={handleBarcodeScan}
                placeholder="Scan Barcode or type SKU + press Enter to add item instantly..."
                className="flex-1 bg-transparent text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-[200px]"
              />
              {scanMsg && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                  {scanMsg}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase text-slate-600">Items (Linked stock auto-deducts)</span>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    items: [...f.items, { inventory_id: '', description: '', hsn_code: '', quantity: 1, unit_price: 0, gst_rate: 12 }],
                  }))
                }
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                + Add Line
              </button>
            </div>
            <div className="space-y-2">
              {form.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div className="col-span-12 sm:col-span-4">
                    <select
                      value={it.inventory_id}
                      onChange={(e) => {
                        const inv = inventory.find((x) => String(x.id) === e.target.value);
                        updateLine(idx, {
                          inventory_id: e.target.value,
                          description: inv ? inv.name : it.description,
                          unit_price: inv ? inv.selling_price : it.unit_price,
                          gst_rate: inv ? inv.gst_rate : it.gst_rate,
                        });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="">-- Custom Item / Service --</option>
                      {inventory.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.name} (Qty: {inv.quantity} | {cur}
                          {inv.selling_price})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <input
                      required
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <input
                      type="number"
                      min="1"
                      value={it.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      title="Qty"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      value={it.unit_price}
                      onChange={(e) => updateLine(idx, { unit_price: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      title="Rate"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <input
                      type="number"
                      step="0.5"
                      value={it.gst_rate}
                      onChange={(e) => updateLine(idx, { gst_rate: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      title="GST %"
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    {form.items.length > 1 && (
                      <button type="button" onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))} className="text-rose-500 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Discount ({cur})</label>
                  <input type="number" min="0" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
                  <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white">
                    <option>UPI</option>
                    <option>Cash</option>
                    <option>Card</option>
                    <option>Bank Transfer</option>
                    <option>Split (Cash+UPI)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Amount Paid Now (blank = full {cur}
                  {grandTotal.toFixed(2)})
                </label>
                <input type="number" step="0.01" value={form.paid_amount} onChange={(e) => setForm({ ...form, paid_amount: e.target.value })} placeholder={grandTotal.toFixed(2)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white" />
              </div>
            </div>
            <div className="flex flex-col justify-center space-y-1 text-sm sm:pl-6">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{cur}{totals.sub.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>CGST + SGST</span>
                <span>{cur}{(totals.tax / 2).toFixed(2)} + {cur}{(totals.tax / 2).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold text-slate-900 border-t border-slate-300 pt-2">
                <span>Grand Total</span>
                <span>{cur}{grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              onClick={(e) => handleCreate(e, 'slip')}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
            >
              Save & Print Slip
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
              Save & Print GST Invoice
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payInv)} onClose={() => setPayInv(null)} title={payInv ? `Record Payment — ${payInv.invoice_number}` : ''} maxWidth="max-w-md">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Amount ({cur})</label>
            <input type="number" step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
              <option>UPI</option>
              <option>Cash</option>
              <option>Card</option>
              <option>Bank Transfer</option>
              <option>Split (Cash+UPI)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Note (Optional)</label>
            <input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="e.g. Paid via GPay / Khata settlement" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayInv(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer">Save Payment</button>
          </div>
        </form>
      </Modal>

      {/* Sales Return / Credit Note Modal */}
      <Modal open={Boolean(returnInv)} onClose={() => setReturnInv(null)} title={returnInv ? `Sales Return / Credit Note — ${returnInv.invoice_number}` : ''} maxWidth="max-w-md">
        <form onSubmit={handleReturn} className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Process a full or partial return. Full returns automatically restore inventory stock when checked below.
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Return / Credit Amount ({cur})</label>
            <input type="number" step="0.01" min="0.01" required value={returnAmount} onChange={(e) => setReturnAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason</label>
            <input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input type="checkbox" checked={returnRestock} onChange={(e) => setReturnRestock(e.target.checked)} className="rounded" />
            Automatically restore returned item quantities back into Inventory
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReturnInv(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer">Confirm Return</button>
          </div>
        </form>
      </Modal>

      <PrintInvoice
        invoice={printState.invoice}
        initialMode={printState.mode}
        onClose={() => setPrintState({ invoice: null, mode: 'invoice' })}
      />
    </div>
  );
}
