import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Stethoscope,
  Store,
  Plus,
  Power,
  IndianRupee,
  Layers,
  LogOut,
  SlidersHorizontal,
  RefreshCw,
  Trash2,
  CalendarClock,
  Lock,
  Bell,
  Mail,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import VeralicaLockup from '../components/VeralicaBrand.jsx';

const FEATURE_META = {
  patients: { label: 'Patient Registry', desc: 'Patient profiles, medical history & allergies' },
  delete_patients: { label: 'Delete Patient Records', desc: 'Allow workspace owner/staff to delete patient records' },
  appointments: { label: 'Appointments & Queue', desc: 'Doctor scheduling & check-in workflow' },
  prescriptions: { label: 'Electronic Prescriptions (Rx)', desc: 'Write Rx, dispense stock & print Rx' },
  inventory: { label: 'Stock / Pharmacy Inventory', desc: 'Business products OR Clinic medical shop (Turn OFF if Doctor has no medical shop)' },
  suppliers: { label: 'Suppliers & Purchase Orders', desc: 'Vendor directory, POs & stock receiving' },
  gst_invoicing: { label: 'A4 GST Tax Invoices', desc: 'Full CGST/SGST tax invoicing & payments' },
  pos_slip: { label: '80mm Thermal POS Slips', desc: 'Compact counter receipt printing' },
  whatsapp_alerts: { label: '1-Click WhatsApp Sharing', desc: 'Send POs to suppliers, Appointment/Rx updates & GST Slips on WhatsApp' },
  analytics: { label: 'Dashboard Charts & Analytics', desc: 'Revenue trends & category charts' },
  expiry_alerts: { label: 'Batch & Expiry Alerts', desc: 'Low-stock & 30-day expiry warnings' },
  team_management: { label: 'Multi-User Team Access', desc: 'Add/manage staff, cashiers, or doctors' },
};

export default function SuperAdmin() {
  const { user, enterWorkspace, logout } = useAuth();
  const [data, setData] = useState(() => getCachedApi('/superadmin/overview'));
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [featureWs, setFeatureWs] = useState(null);
  const [featureDraft, setFeatureDraft] = useState({});
  const [renewWs, setRenewWs] = useState(null);
  const [renewForm, setRenewForm] = useState({ plan: 'Growth', billing_cycle: 'Monthly', package_price: 2499 });
  const [error, setError] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [paymentWs, setPaymentWs] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ upi_id: '', payment_link: '', amount: '', notes: '' });
  const [paymentResult, setPaymentResult] = useState(null);
  const [approveWs, setApproveWs] = useState(null);
  const [approvePassword, setApprovePassword] = useState('');
  const [approveResult, setApproveResult] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailForm, setEmailForm] = useState({
    gmail_user: '',
    gmail_app_password: '',
    super_admin_email: '',
    mail_from: '',
    admin_upi_id: '',
    admin_payment_link: '',
  });
  const [emailStatusMsg, setEmailStatusMsg] = useState('');
  const [hasAppPassword, setHasAppPassword] = useState(false);

  const [form, setForm] = useState({
    category: 'business',
    plan: 'Growth',
    billing_cycle: 'Monthly',
    name: '',
    owner_name: '',
    owner_email: '',
    owner_password: '',
    phone: '',
    gstin: '',
    address: '',
  });

  const load = async () => {
    const res = await api('/superadmin/overview');
    setData(res);
  };

  useEffect(() => {
    load();
    let es;
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (isLocalHost) {
      try {
        es = new EventSource('/api/events');
        es.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'platform_updated' || msg.type === 'workspace_updated') {
              load();
            }
          } catch {}
        };
      } catch {}
    }
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => {
      if (es) es.close();
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/superadmin/workspaces', { method: 'POST', body: form });
      setModalOpen(false);
      setForm({
        category: 'business',
        plan: 'Growth',
        billing_cycle: 'Monthly',
        name: '',
        owner_name: '',
        owner_email: '',
        owner_password: '',
        phone: '',
        gstin: '',
        address: '',
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleStatus = async (ws) => {
    const next = ws.status === 'active' ? 'suspended' : 'active';
    const body = next === 'active' ? { status: 'active', subscription_status: 'paid' } : { status: 'suspended' };
    await api(`/superadmin/workspaces/${ws.id}`, { method: 'PATCH', body });
    await load();
  };

  const changePlan = async (ws, plan) => {
    await api(`/superadmin/workspaces/${ws.id}`, {
      method: 'PATCH',
      body: { plan, apply_plan_defaults: true },
    });
    await load();
  };

  const openFeatures = (ws) => {
    setFeatureWs(ws);
    setFeatureDraft({ ...(ws.features || {}) });
  };

  const saveFeatures = async () => {
    await api(`/superadmin/workspaces/${featureWs.id}`, {
      method: 'PATCH',
      body: { features: featureDraft },
    });
    setFeatureWs(null);
    await load();
  };

  const openRenew = (ws) => {
    setRenewWs(ws);
    setRenewForm({
      plan: ws.plan || 'Growth',
      billing_cycle: ws.billing_cycle || 'Monthly',
      package_price: ws.package_price || 2499,
    });
  };

  const handleRenew = async (e) => {
    e.preventDefault();
    await api(`/superadmin/workspaces/${renewWs.id}/renew`, {
      method: 'POST',
      body: renewForm,
    });
    setRenewWs(null);
    await load();
  };

  const handleDeleteWs = async (ws) => {
    if (!window.confirm(`Permanently delete workspace "${ws.name}" and ALL its data?`)) return;
    await api(`/superadmin/workspaces/${ws.id}`, { method: 'DELETE' });
    await load();
  };

  if (!data) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">Loading Veralica Super Admin Console...</div>;
  }

  const { stats, workspaces, recentInvoices } = data;
  const filteredWs = categoryFilter === 'all' ? workspaces : workspaces.filter((w) => w.category === categoryFilter);
  const in15Days = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-[#011F4B] text-white px-4 sm:px-6 lg:px-10 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 shadow-md border-b border-white/10">
        <div className="flex items-center gap-4">
          <VeralicaLockup dark={true} showErpBadge={true} size="sm" />
          <span className="hidden md:inline-block px-2.5 py-1 rounded-lg bg-[#06C1A6]/15 text-[#06C1A6] text-[11px] font-bold uppercase tracking-[0.12em]">
            Super Admin Console
          </span>
        </div>
        <div className="flex items-center gap-3 relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            title="In-App Notifications"
          >
            <Bell className="w-4 h-4" />
            {(data?.stats?.unreadNotifications || 0) > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {data.stats.unreadNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Notifications ({data?.stats?.unreadNotifications || 0} unread)
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await api('/superadmin/notifications/read-all', { method: 'POST' });
                    await load();
                  }}
                  className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {(data?.notifications || []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">No notifications yet.</div>
                ) : (
                  (data?.notifications || []).map((n) => (
                    <div
                      key={n.id}
                      onClick={async () => {
                        if (!Number(n.is_read)) {
                          await api(`/superadmin/notifications/${n.id}/read`, { method: 'PATCH' });
                          await load();
                        }
                      }}
                      className={`p-3.5 text-xs cursor-pointer hover:bg-slate-50 ${!Number(n.is_read) ? 'bg-violet-50/50' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{n.title}</span>
                        {!Number(n.is_read) && <span className="w-2 h-2 rounded-full bg-violet-600 shrink-0" />}
                      </div>
                      <p className="text-slate-600 mt-0.5">{n.message}</p>
                      <div className="text-[10px] text-slate-400 mt-1">{String(n.created_at || '').slice(0, 16)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <span className="text-xs text-slate-300 hidden sm:inline">{user?.email}</span>
          <button
            onClick={async () => {
              setEmailStatusMsg('');
              try {
                const cfg = await api('/superadmin/email-settings');
                setEmailForm({
                  gmail_user: cfg.gmail_user || '',
                  gmail_app_password: '',
                  super_admin_email: cfg.super_admin_email || '',
                  mail_from: cfg.mail_from || '',
                  admin_upi_id: cfg.admin_upi_id || '',
                  admin_payment_link: cfg.admin_payment_link || '',
                });
                setHasAppPassword(Boolean(cfg.has_app_password));
              } catch {}
              setEmailModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" /> Email Setup
          </button>
          <button
            onClick={async () => {
              try {
                const token = localStorage.getItem('medbiz_token');
                const res = await fetch('/api/superadmin/export-csv', {
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (!res.ok) throw new Error('Failed to export CSV');
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `veralica-platform-data-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              } catch (err) {
                alert(err.message);
              }
            }}
            className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Download CSV
          </button>
          <button
            onClick={async () => {
              try {
                const data = await api('/superadmin/backup');
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `veralica-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
              } catch (err) {
                alert(err.message);
              }
            }}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Download Backup
          </button>
          <button
            onClick={() => {
              setError('');
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Provision New Workspace
          </button>
          <button
            onClick={logout}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-10 space-y-6 sm:space-y-8">
        {/* End-to-End Privacy Isolation Banner */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-emerald-950">
                End-to-End Privacy Mode Active (AES-256-GCM Per-Workspace Encryption)
              </div>
              <div className="text-xs text-emerald-800">
                Super Admin can only view subscriber name, contact, plan, and renewal status — all tenant workspace data (patients, bills, stock, Khata) is strictly private and inaccessible.
              </div>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold uppercase tracking-wide shrink-0">
            Zero-Access Enforced
          </span>
        </div>

        {data && !data.mailerConfigured && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div>
              <span className="font-bold">Gmail SMTP not configured yet:</span> Add <code className="bg-amber-100 px-1.5 py-0.5 rounded">GMAIL_USER</code> and{' '}
              <code className="bg-amber-100 px-1.5 py-0.5 rounded">GMAIL_APP_PASSWORD</code> in <code className="bg-amber-100 px-1.5 py-0.5 rounded">.env.local</code> &amp; Vercel Env Vars to send live Gmail notifications. In-app notifications &amp; links still work!
            </div>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500">Total Workspaces</span>
              <Layers className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-2xl font-bold text-slate-900">{stats.totalWorkspaces}</div>
            <div className="text-xs text-slate-500 mt-1">
              {stats.healthcareWorkspaces} Healthcare • {stats.businessWorkspaces} Business Retailer
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500">Active Package MRR</span>
              <IndianRupee className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-emerald-700">₹{Number(stats.monthlyRecurringRevenue || 0).toLocaleString('en-IN')}</div>
            <div className="text-xs text-slate-500 mt-1">{stats.activeWorkspaces} active subscriptions</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500">Renewals Due (15d)</span>
              <CalendarClock className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-bold text-amber-600">{stats.renewalsDueSoon}</div>
            <div className="text-xs text-slate-500 mt-1">Workspaces nearing renewal date</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500">Data Privacy Status</span>
              <Lock className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-emerald-700">E2E Isolated</div>
            <div className="text-xs text-slate-500 mt-1">{stats.totalUsers} tenant accounts • Zero admin access</div>
          </div>
        </div>

        {/* Workspace Directory */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">All Client Accounts & Subscriptions</h2>
              <p className="text-xs text-slate-500">Manage subscriber plans, approvals, feature toggles, and renewals (workspace data stays 100% private)</p>
            </div>
            <div className="flex gap-2">
              {[
                { k: 'all', label: `All (${workspaces.length})` },
                { k: 'healthcare', label: `Healthcare (${stats.healthcareWorkspaces})` },
                { k: 'business', label: `Business Retailers (${stats.businessWorkspaces})` },
              ].map((f) => (
                <button
                  key={f.k}
                  onClick={() => setCategoryFilter(f.k)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    categoryFilter === f.k ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredWs.map((ws) => {
              const isHc = ws.category === 'healthcare';
              const dueSoon = ws.renewal_date && ws.renewal_date <= in15Days;
              const enabledCount = Object.values(ws.features || {}).filter(Boolean).length;
              const totalFeatCount = Object.keys(ws.features || {}).length;

              return (
                <div key={ws.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:shadow-md transition">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {ws.logo_url ? (
                          <img src={ws.logo_url} alt={ws.name} className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shrink-0" />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isHc ? 'bg-teal-100 text-teal-700' : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            {isHc ? <Stethoscope className="w-5 h-5" /> : <Store className="w-5 h-5" />}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-slate-900">{ws.name}</h3>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{ws.code}</span>
                          </div>
                          <div className="text-xs text-slate-500">
                            Owner: <span className="font-medium text-slate-700">{ws.owner_name}</span> ({ws.owner_email})
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          ws.subscription_status === 'payment_submitted'
                            ? 'bg-sky-100 text-sky-800'
                            : ws.subscription_status === 'payment_sent'
                            ? 'bg-violet-100 text-violet-800'
                            : ws.subscription_status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : ws.status === 'active'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {ws.subscription_status === 'payment_submitted'
                          ? 'Payment Submitted'
                          : ws.subscription_status === 'payment_sent'
                          ? 'Payment Mail Sent'
                          : ws.subscription_status === 'pending'
                          ? 'Pending Request'
                          : ws.status}
                      </span>
                    </div>

                    {ws.payment_ref && (
                      <div className="mt-2 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>Payment Ref / UTR:</strong> <code className="font-mono font-bold">{ws.payment_ref}</code>
                          {ws.payment_notes ? ` — ${ws.payment_notes}` : ''}
                        </span>
                        <span className="text-[10px] text-sky-700">{String(ws.payment_submitted_at || '').slice(0, 16)}</span>
                      </div>
                    )}

                    {/* Subscription & Renewal Strip */}
                    <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-slate-800">{ws.plan}</span>
                        <span className="text-slate-400 mx-1.5">•</span>
                        <span className="text-slate-600">
                          {ws.billing_cycle} (₹{Number(ws.package_price || 0).toLocaleString('en-IN')})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold ${dueSoon ? 'text-amber-700' : 'text-slate-600'}`}>
                          Renews: {ws.renewal_date || '—'}
                        </span>
                        {dueSoon && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                            Due Soon
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-center text-xs">
                      <div className="p-2 rounded-lg bg-slate-50">
                        <div className="text-slate-400">Category</div>
                        <div className={`font-bold capitalize ${isHc ? 'text-teal-700' : 'text-indigo-700'}`}>{ws.category}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50">
                        <div className="text-slate-400">Features ON</div>
                        <div className="font-bold text-slate-900">
                          {enabledCount}/{totalFeatCount}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50">
                        <div className="text-slate-400">Accounts</div>
                        <div className="font-bold text-slate-900">{ws.user_count}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-emerald-50/70">
                        <div className="text-emerald-700">Data Vault</div>
                        <div className="font-bold text-emerald-700 inline-flex items-center gap-1 justify-center">
                          <Lock className="w-3 h-3" /> Encrypted
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={ws.plan}
                        onChange={(e) => changePlan(ws, e.target.value)}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                        title="Change Package (applies package defaults)"
                      >
                        <option value="Starter">Starter</option>
                        <option value="Growth">Growth</option>
                        <option value="Enterprise">Enterprise</option>
                      </select>
                      <button
                        onClick={() => openFeatures(ws)}
                        className="px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" /> Features
                      </button>
                      <button
                        onClick={() => openRenew(ws)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Renew
                      </button>
                      {ws.subscription_status !== 'paid' && (
                        <>
                          <button
                            onClick={() => {
                              setPaymentWs(ws);
                              setPaymentResult(null);
                              setPaymentForm({
                                upi_id: '',
                                payment_link: '',
                                amount: ws.package_price || 2499,
                                notes: '',
                              });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" /> Payment Mail
                          </button>
                          <button
                            onClick={() => {
                              setApproveWs(ws);
                              setApprovePassword('');
                              setApproveResult(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Send ID/Pass
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => toggleStatus(ws)}
                        className={`p-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          ws.status === 'active'
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                        title={ws.status === 'active' ? 'Suspend Workspace' : 'Activate Workspace'}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteWs(ws)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Delete Workspace"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span
                      className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold inline-flex items-center gap-1.5 select-none"
                      title="Workspace data is end-to-end encrypted and strictly private to the subscriber"
                    >
                      <Lock className="w-3.5 h-3.5 text-emerald-600" /> Data Private
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Feature ON/OFF Modal */}
      <Modal
        open={Boolean(featureWs)}
        onClose={() => setFeatureWs(null)}
        title={featureWs ? `Package Features (ON / OFF) — ${featureWs.name}` : ''}
        subtitle={featureWs ? `${featureWs.plan} Plan • Toggle individual modules live for this tenant` : ''}
      >
        {featureWs && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {Object.keys(featureDraft).map((key) => {
                const meta = FEATURE_META[key] || { label: key, desc: '' };
                const enabled = Boolean(featureDraft[key]);
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{meta.label}</div>
                      <div className="text-xs text-slate-500">{meta.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeatureDraft((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                        enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setFeatureWs(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
                Cancel
              </button>
              <button onClick={saveFeatures} className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer">
                Save Feature Flags
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Package Renewal Modal */}
      <Modal
        open={Boolean(renewWs)}
        onClose={() => setRenewWs(null)}
        title={renewWs ? `Renew Package — ${renewWs.name}` : ''}
        subtitle={renewWs ? `Current renewal date: ${renewWs.renewal_date || 'Not set'}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRenew} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Package Plan</label>
            <select
              value={renewForm.plan}
              onChange={(e) => {
                const p = e.target.value;
                const prices = { Starter: 999, Growth: 2499, Enterprise: 4999 };
                setRenewForm({ ...renewForm, plan: p, package_price: prices[p] || 2499 });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="Starter">Starter (₹999)</option>
              <option value="Growth">Growth (₹2,499)</option>
              <option value="Enterprise">Enterprise (₹4,999)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Renewal Cycle</label>
            <select
              value={renewForm.billing_cycle}
              onChange={(e) => setRenewForm({ ...renewForm, billing_cycle: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="Monthly">Monthly (+1 Month)</option>
              <option value="Quarterly">Quarterly (+3 Months)</option>
              <option value="Yearly">Yearly (+12 Months)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Package Price (₹)</label>
            <input
              type="number"
              required
              value={renewForm.package_price}
              onChange={(e) => setRenewForm({ ...renewForm, package_price: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRenewWs(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer">
              Confirm Renewal
            </button>
          </div>
        </form>
      </Modal>

      {/* Provision New Workspace Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision New Tenant Workspace">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleCreate} className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Workspace Category *</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
              <option value="business">Business Retailer (Stock / POS / Wholesale)</option>
              <option value="healthcare">Healthcare (Clinic / Doctor / Pharmacy)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Package & Billing Cycle</label>
            <div className="grid grid-cols-2 gap-2">
              <select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} className="px-2 py-2 rounded-xl border border-slate-300 text-xs">
                <option value="Starter">Starter</option>
                <option value="Growth">Growth</option>
                <option value="Enterprise">Enterprise</option>
              </select>
              <select value={form.billing_cycle} onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })} className="px-2 py-2 rounded-xl border border-slate-300 text-xs">
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Workspace / Organization Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Name *</label>
            <input required value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Email *</label>
            <input type="email" required value={form.owner_email} onChange={(e) => setForm({ ...form, owner_email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Password *</label>
            <input type="password" required value={form.owner_password} onChange={(e) => setForm({ ...form, owner_password: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
            <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer">
              Create Workspace
            </button>
          </div>
        </form>
      </Modal>

      {/* Send Payment Mail Modal */}
      <Modal
        open={Boolean(paymentWs)}
        onClose={() => setPaymentWs(null)}
        title={`Send Payment Mail — ${paymentWs?.name || ''}`}
      >
        {paymentResult ? (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
              <div className="font-bold">Payment request prepared!</div>
              <div className="text-xs mt-1">
                {paymentResult.emailResult?.sent
                  ? `Email sent to ${paymentWs?.owner_email}.`
                  : `SMTP not configured (${paymentResult.emailResult?.reason || 'dry-run'}), but the payment confirmation link is ready below:`}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">User Payment Confirmation Link</label>
              <input
                readOnly
                value={paymentResult.confirmUrl}
                onClick={(e) => e.target.select()}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono bg-slate-50"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPaymentWs(null)}
                className="px-4 py-2 rounded-xl bg-[#011F4B] text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setActionBusy(true);
              try {
                const res = await api(`/superadmin/workspaces/${paymentWs.id}/send-payment-mail`, {
                  method: 'POST',
                  body: paymentForm,
                });
                setPaymentResult(res);
                await load();
              } catch (err) {
                alert(err.message);
              } finally {
                setActionBusy(false);
              }
            }}
            className="space-y-4 text-sm"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">UPI ID (for payment)</label>
              <input
                value={paymentForm.upi_id}
                onChange={(e) => setPaymentForm({ ...paymentForm, upi_id: e.target.value })}
                placeholder="e.g. veralica@okaxis"
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Link (Razorpay / Stripe / QR URL)</label>
              <input
                value={paymentForm.payment_link}
                onChange={(e) => setPaymentForm({ ...paymentForm, payment_link: e.target.value })}
                placeholder="https://rzp.io/l/..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Additional Instructions / Bank Details</label>
              <textarea
                rows={3}
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                placeholder="Bank A/C, IFSC, or payment notes..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPaymentWs(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> {actionBusy ? 'Sending...' : 'Send Payment Email'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Approve & Send Credentials Modal */}
      <Modal
        open={Boolean(approveWs)}
        onClose={() => setApproveWs(null)}
        title={`Approve & Send Credentials — ${approveWs?.name || ''}`}
      >
        {approveResult ? (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
              <div className="font-bold">Workspace Activated!</div>
              <div className="text-xs mt-1">
                {approveResult.emailResult?.sent
                  ? `Login credentials emailed to ${approveResult.credentials?.email}.`
                  : 'SMTP not configured — share these credentials with the owner:'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 font-mono text-xs">
              <div><strong>Email ID:</strong> {approveResult.credentials?.email}</div>
              <div><strong>Password:</strong> {approveResult.credentials?.password}</div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setApproveWs(null)}
                className="px-4 py-2 rounded-xl bg-[#011F4B] text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setActionBusy(true);
              try {
                const res = await api(`/superadmin/workspaces/${approveWs.id}/approve`, {
                  method: 'POST',
                  body: { password: approvePassword },
                });
                setApproveResult(res);
                await load();
              } catch (err) {
                alert(err.message);
              } finally {
                setActionBusy(false);
              }
            }}
            className="space-y-4 text-sm"
          >
            <p className="text-xs text-slate-600">
              Activating <strong>{approveWs?.name}</strong> will mark the subscription as <strong>Paid &amp; Active</strong> and email the owner (<strong>{approveWs?.owner_email}</strong>) their login ID and password.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Password to send (leave blank to auto-generate)
              </label>
              <input
                type="text"
                value={approvePassword}
                onChange={(e) => setApprovePassword(e.target.value)}
                placeholder="Auto-generate secure password (e.g. Veralica@A1B2C3)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApproveWs(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> {actionBusy ? 'Approving...' : 'Approve & Email Credentials'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Email & Payment Setup Modal */}
      <Modal
        open={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        title="Platform Email & Payment Setup (Gmail SMTP)"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setActionBusy(true);
            setEmailStatusMsg('');
            try {
              const res = await api('/superadmin/email-settings', {
                method: 'PUT',
                body: emailForm,
              });
              setHasAppPassword(Boolean(res.mailerConfigured));
              setEmailForm((f) => ({ ...f, gmail_app_password: '' }));
              setEmailStatusMsg(
                res.mailerConfigured
                  ? 'Saved! Gmail SMTP is active and ready to send notifications.'
                  : 'Saved! Add Gmail App Password to activate live email sending.'
              );
              await load();
            } catch (err) {
              alert(err.message);
            } finally {
              setActionBusy(false);
            }
          }}
          className="space-y-4 text-sm"
        >
          {emailStatusMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {emailStatusMsg}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gmail Address *</label>
              <input
                type="email"
                value={emailForm.gmail_user}
                onChange={(e) => setEmailForm({ ...emailForm, gmail_user: e.target.value })}
                placeholder="yourgmail@gmail.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Gmail App Password {hasAppPassword ? '(Saved — leave blank to keep)' : '*'}
              </label>
              <input
                type="password"
                value={emailForm.gmail_app_password}
                onChange={(e) => setEmailForm({ ...emailForm, gmail_app_password: e.target.value })}
                placeholder={hasAppPassword ? '••••••••••••••••' : '16-char Google App Password'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Super Admin Alert Email</label>
              <input
                type="email"
                value={emailForm.super_admin_email}
                onChange={(e) => setEmailForm({ ...emailForm, super_admin_email: e.target.value })}
                placeholder="Where new request & UTR alerts go"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Sender Display Name / From</label>
              <input
                value={emailForm.mail_from}
                onChange={(e) => setEmailForm({ ...emailForm, mail_from: e.target.value })}
                placeholder='"VERALICA ERP" <yourgmail@gmail.com>'
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default UPI ID (for Payment Mails)</label>
              <input
                value={emailForm.admin_upi_id}
                onChange={(e) => setEmailForm({ ...emailForm, admin_upi_id: e.target.value })}
                placeholder="veralica@okaxis"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Default Payment Link</label>
              <input
                value={emailForm.admin_payment_link}
                onChange={(e) => setEmailForm({ ...emailForm, admin_payment_link: e.target.value })}
                placeholder="https://rzp.io/l/..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={actionBusy}
              onClick={async () => {
                setActionBusy(true);
                setEmailStatusMsg('');
                try {
                  const res = await api('/superadmin/email-settings/test', {
                    method: 'POST',
                    body: { to: emailForm.super_admin_email || emailForm.gmail_user },
                  });
                  setEmailStatusMsg(res.message);
                } catch (err) {
                  alert(err.message);
                } finally {
                  setActionBusy(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Send Test Email
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEmailModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs cursor-pointer">
                Close
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? 'Saving...' : 'Save Email Settings'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
