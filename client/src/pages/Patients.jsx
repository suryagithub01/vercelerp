import React, { useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, HeartPulse, Phone, MapPin } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';

const EMPTY_FORM = {
  name: '',
  dob: '',
  gender: 'Male',
  phone: '',
  email: '',
  blood_group: 'O+',
  address: '',
  allergies: '',
  medical_history: '',
};

export default function Patients() {
  const { workspace } = useAuth();
  const canDeletePatients = workspace?.features?.delete_patients !== false;
  const [patients, setPatients] = useState(() => getCachedApi('/patients') || []);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  const load = async (q = search) => {
    const rows = await api(`/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    setPatients(rows);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name || '',
      dob: p.dob || '',
      gender: p.gender || 'Other',
      phone: p.phone || '',
      email: p.email || '',
      blood_group: p.blood_group || '',
      address: p.address || '',
      allergies: p.allergies || '',
      medical_history: p.medical_history || '',
    });
    setError('');
    setModalOpen(true);
  };

  const openProfile = async (id) => {
    const full = await api(`/patients/${id}`);
    setProfile(full);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api(`/patients/${editing.id}`, { method: 'PUT', body: form });
      } else {
        await api('/patients', { method: 'POST', body: form });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this patient and their associated records?')) return;
    await api(`/patients/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Registry</h1>
          <p className="text-sm text-slate-500">Manage patient demographics, allergies, medical history, and visits</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Register Patient
        </button>
      </div>

      {/* Search bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            load(e.target.value);
          }}
          placeholder="Search by patient name, ID (PAT-1001), phone, or email..."
          className="flex-1 text-sm focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Contact</th>
                <th className="px-5 py-3">Blood / Gender</th>
                <th className="px-5 py-3">Allergies</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {patients.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs font-mono text-slate-400">{p.patient_code}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="text-slate-800">{p.phone}</div>
                    <div className="text-xs text-slate-400">{p.email || '—'}</div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 mr-2">
                      {p.blood_group || '—'}
                    </span>
                    <span className="text-xs text-slate-600">{p.gender}</span>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    {p.allergies && p.allergies.toLowerCase() !== 'none' ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">{p.allergies}</span>
                    ) : (
                      <span className="text-slate-400">None</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openProfile(p.id)}
                        className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50 cursor-pointer"
                        title="View Full Medical Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openEdit(p)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {canDeletePatients && (
                        <button
                          onClick={() => handleDelete(p.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {patients.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                    No patients found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Patient — ${editing.patient_code}` : 'Register New Patient'}
      >
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone *</label>
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth</label>
            <input
              type="date"
              value={form.dob}
              onChange={(e) => setForm({ ...form, dob: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Blood Group</label>
              <select
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg}>{bg}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Known Allergies</label>
            <input
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              placeholder="e.g. Penicillin, Sulfa drugs, or None"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Medical History / Chronic Conditions</label>
            <textarea
              rows={3}
              value={form.medical_history}
              onChange={(e) => setForm({ ...form, medical_history: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer">
              {editing ? 'Save Changes' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Full Patient Profile Modal */}
      <Modal
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        title={profile ? `${profile.name} (${profile.patient_code})` : ''}
        subtitle={profile ? `${profile.gender} • Blood: ${profile.blood_group || '—'} • DOB: ${profile.dob || '—'}` : ''}
        maxWidth="max-w-3xl"
      >
        {profile && (
          <div className="space-y-5 text-sm">
            <div className="grid sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="w-4 h-4 text-teal-600" /> {profile.phone}
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <MapPin className="w-4 h-4 text-teal-600" /> {profile.address || 'No address on file'}
              </div>
              <div className="sm:col-span-2 flex items-start gap-2 text-slate-700">
                <HeartPulse className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold">Allergies:</span> {profile.allergies || 'None'} •{' '}
                  <span className="font-semibold">History:</span> {profile.medical_history || 'No chronic history recorded'}
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Recent Prescriptions ({profile.prescriptions?.length || 0})</h4>
              {profile.prescriptions?.length ? (
                <div className="space-y-2">
                  {profile.prescriptions.map((rx) => (
                    <div key={rx.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{rx.rx_number} — {rx.diagnosis}</div>
                        <div className="text-xs text-slate-500">{rx.doctor_name} • {new Date(rx.created_at).toLocaleDateString()}</div>
                      </div>
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-teal-50 text-teal-700">{rx.status}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No prescriptions yet.</p>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Appointment History ({profile.appointments?.length || 0})</h4>
              {profile.appointments?.length ? (
                <div className="space-y-2">
                  {profile.appointments.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-slate-900">{a.appointment_date} at {a.appointment_time} — {a.doctor_name}</div>
                        <div className="text-xs text-slate-500">{a.reason}</div>
                      </div>
                      <span className="text-xs uppercase font-semibold text-slate-600">{a.status}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No appointments yet.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
