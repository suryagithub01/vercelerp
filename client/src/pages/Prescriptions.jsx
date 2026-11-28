import React, { useEffect, useState } from 'react';
import { Plus, Printer, CheckCircle, Receipt, Trash2, Pill, MessageCircle } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import PrintPrescription from '../components/PrintPrescription.jsx';
import { openWhatsApp, buildPrescriptionMessage } from '../utils/whatsapp.js';

export default function Prescriptions({ onBillPrescription }) {
  const { user, workspace, settings } = useAuth();
  // If doctor/clinic has NO medical shop (inventory feature turned OFF), hide all medical inventory controls
  const hasPharmacy = workspace?.features?.inventory !== false;
  const canWhatsApp = workspace?.features?.whatsapp_alerts !== false;

  const [prescriptions, setPrescriptions] = useState(() => getCachedApi('/prescriptions') || []);
  const [patients, setPatients] = useState(() => getCachedApi('/patients') || []);
  const [doctors, setDoctors] = useState(() => getCachedApi('/auth/doctors') || []);
  const [inventory, setInventory] = useState(() => getCachedApi('/inventory') || getCachedApi('/inventory?') || []);
  const [modalOpen, setModalOpen] = useState(false);
  const [printRx, setPrintRx] = useState(null);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    patient_id: '',
    doctor_id: '',
    diagnosis: '',
    vitals: '',
    notes: '',
    items: [{ inventory_id: '', medicine_name: '', dosage: '1 tab', frequency: 'Twice daily', duration: '5 days', quantity: 1 }],
  });

  const load = async () => {
    const [rxs, pats, docs, inv] = await Promise.all([
      api('/prescriptions'),
      api('/patients'),
      api('/auth/doctors'),
      hasPharmacy ? api('/inventory') : Promise.resolve([]),
    ]);
    setPrescriptions(rxs);
    setPatients(pats);
    setDoctors(docs);
    setInventory(inv);
    setForm((f) => ({
      ...f,
      patient_id: f.patient_id || (pats[0] ? String(pats[0].id) : ''),
      doctor_id: f.doctor_id || (user?.role === 'doctor' ? String(user.id) : docs[0] ? String(docs[0].id) : ''),
    }));
  };

  useEffect(() => {
    load();
  }, [workspace?.id, hasPharmacy]);

  const updateItem = (idx, patch) => {
    setForm((f) => {
      const next = [...f.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...f, items: next };
    });
  };

  const addItemRow = () => {
    setForm((f) => ({
      ...f,
      items: [...f.items, { inventory_id: '', medicine_name: '', dosage: '1 tab', frequency: 'Once daily', duration: '5 days', quantity: 1 }],
    }));
  };

  const removeItemRow = (idx) => {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        items: form.items.map((it) => ({
          ...it,
          inventory_id: hasPharmacy ? it.inventory_id : null,
        })),
      };
      await api('/prescriptions', { method: 'POST', body: payload });
      setModalOpen(false);
      setForm((f) => ({
        ...f,
        diagnosis: '',
        vitals: '',
        notes: '',
        items: [{ inventory_id: '', medicine_name: '', dosage: '1 tab', frequency: 'Twice daily', duration: '5 days', quantity: 1 }],
      }));
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDispense = async (rx) => {
    if (!window.confirm(`Dispense ${rx.rx_number} and deduct linked medicines from pharmacy stock?`)) return;
    try {
      await api(`/prescriptions/${rx.id}/dispense`, { method: 'POST' });
      await load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (rx) => {
    if (!window.confirm(`Delete prescription ${rx.rx_number}?`)) return;
    await api(`/prescriptions/${rx.id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Electronic Prescriptions (Rx)</h1>
          <p className="text-sm text-slate-500">
            {hasPharmacy
              ? 'Write prescriptions linked to in-house pharmacy stock, dispense, print & bill'
              : 'Write and print custom-branded clinical prescriptions (Doctor / Clinic-only mode)'}
          </p>
        </div>
        <button
          onClick={() => {
            setError('');
            setModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Write Prescription
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {prescriptions.map((rx) => (
          <div key={rx.id} className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                    {rx.rx_number}
                  </span>
                  {hasPharmacy && (
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        rx.status === 'dispensed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {rx.status}
                    </span>
                  )}
                  <span className="text-xs text-slate-400">{new Date(rx.created_at).toLocaleDateString()}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-2">
                  {rx.patient_name} <span className="text-xs font-normal text-slate-400">({rx.patient_code})</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  <span className="font-semibold">Doctor:</span> {rx.doctor_name} •{' '}
                  <span className="font-semibold">Diagnosis:</span> {rx.diagnosis}
                </p>
                {rx.vitals && <p className="text-xs text-slate-500 mt-0.5">Vitals: {rx.vitals}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasPharmacy && rx.status === 'pending' && (
                  <button
                    onClick={() => handleDispense(rx)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Dispense Stock
                  </button>
                )}
                <button
                  onClick={() => onBillPrescription(rx)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" /> Bill Patient
                </button>
                {canWhatsApp && (
                  <button
                    onClick={() => openWhatsApp(rx.patient_phone, buildPrescriptionMessage(rx, settings))}
                    className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    title="Send Prescription to Patient on WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Rx
                  </button>
                )}
                <button
                  onClick={() => setPrintRx(rx)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Rx
                </button>
                <button
                  onClick={() => handleDelete(rx)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                  title="Delete Prescription"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(rx.items || []).map((item) => (
                <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate">{item.medicine_name}</span>
                  </div>
                  <div className="text-slate-600 mt-1">
                    {item.dosage} • {item.frequency} • {item.duration}
                  </div>
                  <div className="text-slate-400 mt-1 flex items-center justify-between">
                    <span>Qty: {item.quantity}</span>
                    {hasPharmacy && item.inventory_id && (
                      <span className={item.stock_available < item.quantity ? 'text-rose-600 font-semibold' : 'text-emerald-600'}>
                        In Stock: {item.stock_available}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {prescriptions.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
            No prescriptions created yet.
          </div>
        )}
      </div>

      {/* Create Rx Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Write New Prescription" maxWidth="max-w-3xl">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
              <select
                required
                value={form.patient_id}
                onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.patient_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Prescribing Doctor *</label>
              <select
                required
                value={form.doctor_id}
                onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Diagnosis *</label>
              <input
                required
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                placeholder="e.g. Acute Upper Respiratory Infection"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vitals</label>
              <input
                value={form.vitals}
                onChange={(e) => setForm({ ...form, vitals: e.target.value })}
                placeholder="BP: 120/80 | Temp: 98.6°F | SpO2: 99%"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase text-slate-600">
                {hasPharmacy ? 'Medicines (Linked to Pharmacy Stock)' : 'Prescribed Medicines'}
              </label>
              <button type="button" onClick={addItemRow} className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer">
                + Add Medicine
              </button>
            </div>
            <div className="space-y-3">
              {form.items.map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-12 gap-2 items-end">
                  {hasPharmacy && (
                    <div className="col-span-12 sm:col-span-5">
                      <label className="block text-[11px] text-slate-500 mb-0.5">Select from Pharmacy Stock</label>
                      <select
                        value={item.inventory_id}
                        onChange={(e) => {
                          const invId = e.target.value;
                          const found = inventory.find((i) => String(i.id) === invId);
                          updateItem(idx, {
                            inventory_id: invId,
                            medicine_name: found ? found.name : item.medicine_name,
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="">-- Custom Medicine --</option>
                        {inventory.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} (Stock: {inv.quantity})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className={hasPharmacy ? 'col-span-12 sm:col-span-4' : 'col-span-12 sm:col-span-9'}>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Medicine Name *</label>
                    <input
                      required
                      placeholder="e.g. Tab. Paracetamol 650mg"
                      value={item.medicine_name}
                      onChange={(e) => updateItem(idx, { medicine_name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-10 sm:col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-0.5">Qty *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right">
                    {form.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="col-span-4">
                    <input
                      placeholder="Dosage (e.g. 1 tab)"
                      value={item.dosage}
                      onChange={(e) => updateItem(idx, { dosage: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-4">
                    <input
                      placeholder="Frequency (e.g. Twice daily)"
                      value={item.frequency}
                      onChange={(e) => updateItem(idx, { frequency: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="col-span-4">
                    <input
                      placeholder="Duration (e.g. 5 days)"
                      value={item.duration}
                      onChange={(e) => updateItem(idx, { duration: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Clinical Advice / Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer">
              Save Prescription
            </button>
          </div>
        </form>
      </Modal>

      <PrintPrescription prescription={printRx} onClose={() => setPrintRx(null)} />
    </div>
  );
}
