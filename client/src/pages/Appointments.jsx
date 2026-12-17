import React, { useEffect, useState } from 'react';
import { Plus, Calendar, CheckCircle2, UserCheck, XCircle, Trash2, MessageCircle } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import { openWhatsApp, buildAppointmentMessage } from '../utils/whatsapp.js';

const STATUS_BADGE = {
  scheduled: 'bg-sky-100 text-sky-700',
  checked_in: 'bg-amber-100 text-amber-800',
  completed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
};

export default function Appointments() {
  const { workspace, settings } = useAuth();
  const canWhatsApp = workspace?.features?.whatsapp_alerts !== false;
  const [appointments, setAppointments] = useState(() => getCachedApi('/appointments') || []);
  const [patients, setPatients] = useState(() => getCachedApi('/patients') || []);
  const [doctors, setDoctors] = useState(() => getCachedApi('/auth/doctors') || []);
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    patient_id: '',
    doctor_id: '',
    appointment_date: new Date().toISOString().slice(0, 10),
    appointment_time: '10:30',
    reason: '',
    notes: '',
  });
  const [error, setError] = useState('');

  const load = async (st = statusFilter) => {
    const [apts, pats, docs] = await Promise.all([
      api(`/appointments${st ? `?status=${st}` : ''}`),
      api('/patients'),
      api('/auth/doctors'),
    ]);
    setAppointments(apts);
    setPatients(pats);
    setDoctors(docs);
    if (!form.patient_id && pats[0]) setForm((f) => ({ ...f, patient_id: String(pats[0].id) }));
    if (!form.doctor_id && docs[0]) setForm((f) => ({ ...f, doctor_id: String(docs[0].id) }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/appointments', { method: 'POST', body: form });
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateStatus = async (id, status) => {
    await api(`/appointments/${id}`, { method: 'PATCH', body: { status } });
    await load();
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this appointment?')) return;
    await api(`/appointments/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments & Queue</h1>
          <p className="text-sm text-slate-500">Schedule doctor visits and track check-in to completion</p>
        </div>
        <button
          onClick={() => {
            setError('');
            setModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Book Appointment
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All' },
          { key: 'scheduled', label: 'Scheduled' },
          { key: 'checked_in', label: 'Checked-In' },
          { key: 'completed', label: 'Completed' },
          { key: 'cancelled', label: 'Cancelled' },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => {
              setStatusFilter(f.key);
              load(f.key);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              statusFilter === f.key
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Date & Time</th>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Doctor</th>
                <th className="px-5 py-3">Reason</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appointments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-teal-600" />
                      {a.appointment_date}
                    </div>
                    <div className="text-xs text-slate-500">{a.appointment_time}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900">{a.patient_name}</div>
                    <div className="text-xs text-slate-400">{a.patient_code} • {a.patient_phone}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-slate-800">{a.doctor_name}</div>
                    <div className="text-xs text-slate-400">{a.specialization}</div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-700 max-w-xs">{a.reason || 'General Consultation'}</td>
                  <td className="px-5 py-3.5">
                    <select
                      value={a.status}
                      onChange={(e) => updateStatus(a.id, e.target.value)}
                      aria-label={`Status for ${a.patient_name}`}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border border-transparent cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500 ${STATUS_BADGE[a.status] || 'bg-slate-100 text-slate-700'}`}
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="checked_in">Checked In</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {canWhatsApp && (
                        <button
                          onClick={() => openWhatsApp(a.patient_phone, buildAppointmentMessage(a, settings))}
                          className="px-2.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Send Appointment Update on WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                      )}
                      {a.status === 'scheduled' && (
                        <button
                          onClick={() => updateStatus(a.id, 'checked_in')}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Check-In
                        </button>
                      )}
                      {(a.status === 'scheduled' || a.status === 'checked_in') && (
                        <>
                          <button
                            onClick={() => updateStatus(a.id, 'completed')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                          </button>
                          <button
                            onClick={() => updateStatus(a.id, 'cancelled')}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                            title="Cancel"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => remove(a.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {appointments.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    No appointments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Book New Appointment">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
            <select
              required
              value={form.patient_id}
              onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patient_code})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Doctor *</label>
            <select
              required
              value={form.doctor_id}
              onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="">Select doctor...</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} — {d.specialization}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
            <input
              type="date"
              required
              value={form.appointment_date}
              onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Time *</label>
            <input
              type="time"
              required
              value={form.appointment_time}
              onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Chief Complaint / Reason</label>
            <input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Fever follow-up, routine checkup..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer">
              Confirm Booking
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
