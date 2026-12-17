import React, { useEffect, useState } from 'react';
import { Save, UserPlus, Plus, X, Trash2, CalendarClock, Upload, CheckCircle2, Download, Globe, QrCode } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';

const STAFF_ROLES_HC = [
  { value: 'doctor', label: 'Doctor (Patients, Appointments, Rx)' },
  { value: 'receptionist', label: 'Receptionist (Patients, Appointments, Billing)' },
  { value: 'pharmacist', label: 'Pharmacist (Rx, Pharmacy Stock, Billing, Suppliers)' },
  { value: 'cashier', label: 'Cashier (POS Billing & Stock View)' },
  { value: 'manager', label: 'Clinic Manager (Full Operations & Reports)' },
  { value: 'owner', label: 'Co-Owner (Full Access + Settings)' },
];

const STAFF_ROLES_BIZ = [
  { value: 'cashier', label: 'Cashier (POS Billing & Stock View)' },
  { value: 'manager', label: 'Store Manager (Full Operations & Reports)' },
  { value: 'staff', label: 'Inventory & Billing Staff' },
  { value: 'owner', label: 'Co-Owner (Full Access + Settings)' },
];

export default function Settings() {
  const { workspace, setWorkspace, user } = useAuth();
  const isHc = workspace?.category === 'healthcare';
  const [form, setForm] = useState(workspace || {});
  const [rxConfig, setRxConfig] = useState(workspace?.rx_config || {});
  const [categories, setCategories] = useState(workspace?.custom_categories || []);
  const [units, setUnits] = useState(workspace?.custom_units || []);
  const [newCat, setNewCat] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [pendingLogoData, setPendingLogoData] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [users, setUsers] = useState([]);
  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: isHc ? 'doctor' : 'staff',
    staff_role: isHc ? 'doctor' : 'cashier',
    specialization: '',
    phone: '',
  });
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [csvType, setCsvType] = useState('all');
  const [error, setError] = useState('');

  const handleDownloadCsv = async () => {
    setDownloadingCsv(true);
    try {
      const token = localStorage.getItem('medbiz_token');
      const res = await fetch(`/api/settings/export-csv?type=${encodeURIComponent(csvType)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to export CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${workspace?.code || 'workspace'}-${csvType}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      const data = await api('/settings/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-${workspace?.code || 'workspace'}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    } finally {
      setDownloadingBackup(false);
    }
  };

  const loadUsers = async () => {
    const u = await api('/auth/users');
    setUsers(u);
  };

  useEffect(() => {
    setForm(workspace || {});
    setRxConfig(workspace?.rx_config || {});
    setCategories(workspace?.custom_categories || []);
    setUnits(workspace?.custom_units || []);
    loadUsers();
  }, [workspace?.id]);

  const saveWorkspaceSettings = async (overrideCats = categories, overrideUnits = units, overrideRx = rxConfig) => {
    const updated = await api('/settings', {
      method: 'PUT',
      body: {
        ...form,
        rx_config: overrideRx,
        custom_categories: overrideCats,
        custom_units: overrideUnits,
      },
    });
    setWorkspace(updated);
    setSavedMsg('Branding, settings & customizations saved!');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleLogoFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose a logo image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPendingLogoData(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleUploadAndSaveLogo = async () => {
    if (!pendingLogoData) return;
    setUploadingLogo(true);
    try {
      const updated = await api('/settings/logo', {
        method: 'POST',
        body: { dataUrl: pendingLogoData },
      });
      setWorkspace(updated);
      setForm((prev) => ({ ...prev, logo_url: updated.logo_url }));
      setPendingLogoData('');
      setSavedMsg('Logo uploaded and saved to live server!');
      setTimeout(() => setSavedMsg(''), 3500);
    } catch (err) {
      alert(err.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    const updated = await api('/settings/logo', { method: 'DELETE' });
    setWorkspace(updated);
    setForm((prev) => ({ ...prev, logo_url: '' }));
    setPendingLogoData('');
    setSavedMsg('Logo removed.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await saveWorkspaceSettings();
  };

  const addCategory = async () => {
    const val = newCat.trim();
    if (!val || categories.includes(val)) return;
    const next = [...categories, val];
    setCategories(next);
    setNewCat('');
    await saveWorkspaceSettings(next, units);
  };

  const removeCategory = async (cat) => {
    if (categories.length <= 1) return alert('At least one category must remain.');
    const next = categories.filter((c) => c !== cat);
    setCategories(next);
    await saveWorkspaceSettings(next, units);
  };

  const addUnit = async () => {
    const val = newUnit.trim();
    if (!val || units.includes(val)) return;
    const next = [...units, val];
    setUnits(next);
    setNewUnit('');
    await saveWorkspaceSettings(categories, next);
  };

  const removeUnit = async (u) => {
    if (units.length <= 1) return alert('At least one unit must remain.');
    const next = units.filter((x) => x !== u);
    setUnits(next);
    await saveWorkspaceSettings(categories, next);
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/auth/users', { method: 'POST', body: newUser });
      setUserModal(false);
      setNewUser({ name: '', email: '', password: '', role: isHc ? 'doctor' : 'staff', specialization: '', phone: '' });
      await loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleActive = async (u) => {
    await api(`/auth/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } });
    await loadUsers();
  };

  const deleteUser = async (u) => {
    if (!window.confirm(`Remove user "${u.name}" from this workspace?`)) return;
    try {
      await api(`/auth/users/${u.id}`, { method: 'DELETE' });
      await loadUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isHc ? 'Clinic Settings, Customizer & Team' : 'Store Settings, Customizer & Staff'}
          </h1>
          <p className="text-sm text-slate-500">
            Customize your product categories, units, GST profile, and staff accounts
          </p>
        </div>
        <div className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200 flex items-center gap-3 text-xs">
          <CalendarClock className="w-4 h-4 text-indigo-600" />
          <div>
            <div className="font-bold text-slate-900">
              {workspace?.plan} Plan • {workspace?.billing_cycle || 'Monthly'}
            </div>
            <div className="text-slate-500">Renews on: {workspace?.renewal_date || '—'}</div>
          </div>
        </div>
      </div>

      {/* Custom Categories & Units Customizer */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">
              {isHc ? 'Custom Pharmacy Categories' : 'Custom Product Categories'}
            </h2>
            <p className="text-xs text-slate-500">Add or remove categories used in your inventory & filters</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold"
              >
                {cat}
                <button
                  type="button"
                  onClick={() => removeCategory(cat)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Remove category"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCategory())}
              placeholder={isHc ? 'e.g. Syrups, Diagnostics...' : 'e.g. Footwear, Cosmetics, Stationery...'}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="button"
              onClick={addCategory}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">Custom Measurement Units</h2>
            <p className="text-xs text-slate-500">Add or remove units (Piece, Kg, Box, Litre, Dozen, etc.)</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {units.map((u) => (
              <span
                key={u}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-semibold"
              >
                {u}
                <button
                  type="button"
                  onClick={() => removeUnit(u)}
                  className="text-indigo-400 hover:text-rose-600 cursor-pointer"
                  title="Remove unit"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addUnit())}
              placeholder="e.g. Dozen, Meter, Carton..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="button"
              onClick={addUnit}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </div>
      </div>

      {/* Organization Profile */}
      <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">
            {isHc ? 'Clinic Profile (Shown on Rx, GST Invoices & Slips)' : 'Business / Store Profile (Shown on GST Invoices & Slips)'}
          </h2>
          {savedMsg && <span className="text-xs font-semibold text-emerald-600">{savedMsg}</span>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Organization Name</label>
            <input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tagline / Subtitle</label>
            <input value={form.subtitle || ''} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
            <input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Email</label>
            <input value={form.owner_email || ''} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
            <input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency</label>
              <input value={form.currency_symbol || '₹'} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            {isHc && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Consultation Fee</label>
                <input type="number" value={form.default_consultation_fee ?? 500} onChange={(e) => setForm({ ...form, default_consultation_fee: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              </div>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
            <input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>

          {/* White-Label Branding Controls */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isHc ? 'Medical Reg / Clinic License No.' : 'Trade License / Reg No.'}
            </label>
            <input
              value={form.reg_number || ''}
              onChange={(e) => setForm({ ...form, reg_number: e.target.value })}
              placeholder={isHc ? 'e.g. MCI-44821 / KMC-9021' : 'e.g. UDYAM-KA-01-0012345'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Theme Color (Panel & Prints)</label>
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                { k: 'teal', cls: 'bg-teal-600' },
                { k: 'indigo', cls: 'bg-indigo-600' },
                { k: 'blue', cls: 'bg-blue-600' },
                { k: 'emerald', cls: 'bg-emerald-600' },
                { k: 'rose', cls: 'bg-rose-600' },
                { k: 'slate', cls: 'bg-slate-700' },
              ].map((c) => (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => setForm({ ...form, brand_color: c.k })}
                  className={`w-7 h-7 rounded-full ${c.cls} cursor-pointer transition ${
                    form.brand_color === c.k ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  title={c.k}
                />
              ))}
            </div>
          </div>

          <div className="sm:col-span-2 grid sm:grid-cols-2 gap-4 items-center bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Your Brand Logo (PNG / JPG / WEBP / SVG, max 2 MB)</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                onChange={handleLogoFileSelect}
                className="text-xs text-slate-600 block w-full file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-700 file:cursor-pointer"
              />
              {pendingLogoData && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={handleUploadAndSaveLogo}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingLogo ? 'Uploading...' : 'Upload & Save Logo'}
                </button>
              )}
              <input
                value={form.logo_url || ''}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                placeholder="Or paste logo image URL and click Save Branding below..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
            <div className="flex items-center gap-3">
              {pendingLogoData || form.logo_url ? (
                <>
                  <img
                    src={pendingLogoData || form.logo_url}
                    alt="Brand Logo Preview"
                    className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-xs"
                  />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                      {pendingLogoData ? (
                        <span className="text-amber-700">Ready to upload — click "Upload & Save Logo"</span>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Saved live on server</span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-xs text-slate-400">No custom logo uploaded yet.</span>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Custom Print Footer Note (Printed on your GST Invoices, Slips {isHc ? '& Prescriptions' : ''})
            </label>
            <input
              value={form.print_footer || ''}
              onChange={(e) => setForm({ ...form, print_footer: e.target.value })}
              placeholder={`Thank you for choosing ${form.name || 'us'}!`}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {/* UPI Payment QR Code Setup */}
          <div className="sm:col-span-2 bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 flex items-center gap-2 text-xs font-bold uppercase text-indigo-800">
              <QrCode className="w-4 h-4" /> UPI Payment QR Code (Auto-prints on A4 GST Invoices & 80mm Slips)
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-indigo-900 mb-1">UPI ID (VPA)</label>
              <input
                value={form.upi_id || ''}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                placeholder="e.g. yourshop@okhdfcbank or 9876543210@ybl"
                className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-indigo-900 mb-1">UPI Account / Payee Name</label>
              <input
                value={form.upi_name || ''}
                onChange={(e) => setForm({ ...form, upi_name: e.target.value })}
                placeholder={form.name || 'Business / Clinic Name'}
                className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-sm"
              />
            </div>
          </div>

          {isHc && (
            <div className="sm:col-span-2 bg-teal-50/60 border border-teal-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold uppercase text-teal-800">Prescription Print Customizer (Default Layout)</div>
              <div className="flex flex-wrap gap-3 text-xs">
                {[
                  ['show_logo', 'Show Logo'],
                  ['show_address', 'Show Clinic Address'],
                  ['show_reg_no', 'Show Reg No.'],
                  ['show_vitals', 'Show Vitals'],
                  ['show_allergies', 'Show Allergies'],
                  ['show_signature', 'Show Doctor Signature'],
                ].map(([k, label]) => (
                  <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                    <input
                      type="checkbox"
                      checked={rxConfig[k] !== false}
                      onChange={(e) => setRxConfig({ ...rxConfig, [k]: e.target.checked })}
                      className="rounded text-teal-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-teal-900 mb-1">Optional Prescription Top Header Note</label>
                <input
                  value={rxConfig.header_note || ''}
                  onChange={(e) => setRxConfig({ ...rxConfig, header_note: e.target.value })}
                  placeholder="e.g. By Appointment Only • Emergency Call +91 80 4123 8900"
                  className="w-full px-3 py-1.5 rounded-lg border border-teal-200 bg-white text-xs"
                />
              </div>
            </div>
          )}
        </div>
        <div className="flex justify-end">
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
            <Save className="w-4 h-4" /> Save Branding & Profile
          </button>
        </div>
      </form>

      {/* Team Members */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">{isHc ? 'Doctors & Clinic Staff' : 'Store Managers & Staff'}</h2>
            <p className="text-xs text-slate-500">Add, disable, or delete team members in {workspace?.name}</p>
          </div>
          <button
            onClick={() => {
              setError('');
              setUserModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Add Team Member
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Title</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{u.name}</td>
                  <td className="px-5 py-3 text-slate-600">{u.email}</td>
                  <td className="px-5 py-3 uppercase text-xs font-bold text-indigo-700">{u.staff_role || u.role}</td>
                  <td className="px-5 py-3 text-xs text-slate-500">{u.specialization || '—'}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => toggleActive(u)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                          u.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {u.active ? 'Active' : 'Disabled'}
                      </button>
                      {u.id !== user?.id && (
                        <button
                          onClick={() => deleteUser(u)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Backup & Custom Domain */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-600" /> 1-Click Full Data Backup
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Download a complete JSON snapshot of your invoices, stock, suppliers, Khata payments, and records anytime for offline safekeeping.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleDownloadBackup}
              disabled={downloadingBackup}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloadingBackup ? 'Preparing Backup...' : 'Download Workspace Backup (.json)'}
            </button>
            <select
              value={csvType}
              onChange={(e) => setCsvType(e.target.value)}
              className="px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
            >
              <option value="all">All Data (Structured CSV)</option>
              {isHc && <option value="patients">Patients CSV</option>}
              {isHc && <option value="appointments">Appointments CSV</option>}
              <option value="inventory">Inventory CSV</option>
              <option value="invoices">Invoices CSV</option>
              <option value="suppliers">Suppliers CSV</option>
            </select>
            <button
              onClick={handleDownloadCsv}
              disabled={downloadingCsv}
              className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloadingCsv ? 'Exporting CSV...' : 'Download Structured CSV (.csv)'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-indigo-600" /> Custom Domain Setup
          </h2>
          <p className="text-xs text-slate-500">
            Want to run on your own domain (e.g. <span className="font-mono font-semibold text-slate-700">erp.yourdomain.com</span>)?
          </p>
          <ol className="text-xs text-slate-600 list-decimal pl-4 space-y-1">
            <li>Open Vercel Project Settings → <strong>Domains</strong> and add your domain.</li>
            <li>Add a <strong>CNAME</strong> record pointing to <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">cname.vercel-dns.com</span>.</li>
            <li>SSL certificate activates automatically within minutes with zero downtime.</li>
          </ol>
        </div>
      </div>

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Add Workspace Team Member">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleAddUser} className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
            <input required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email *</label>
            <input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Password *</label>
            <input type="password" required value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Role & Permissions *</label>
            <select
              value={newUser.staff_role || newUser.role}
              onChange={(e) => {
                const sr = e.target.value;
                setNewUser({
                  ...newUser,
                  staff_role: sr,
                  role: sr === 'owner' ? 'owner' : sr === 'doctor' ? 'doctor' : 'staff',
                });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              {(isHc ? STAFF_ROLES_HC : STAFF_ROLES_BIZ).map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Title / Specialization (Optional)</label>
            <input value={newUser.specialization} onChange={(e) => setNewUser({ ...newUser, specialization: e.target.value })} placeholder={isHc ? 'e.g. MD Physician / Senior Pharmacist' : 'e.g. Counter Cashier / Store Manager'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer">Create Member</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
