import React, { useState, useEffect } from 'react';
import {
  Activity,
  LayoutDashboard,
  Users,
  CalendarClock,
  FileText,
  Package,
  Truck,
  Receipt,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Stethoscope,
  Store,
  ShieldCheck,
  ArrowLeft,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout({ activeTab, setActiveTab, children }) {
  const { user, workspace, exitWorkspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const isHc = workspace?.category === 'healthcare';
  const isSuper = user?.role === 'super_admin';
  const isOwnerOrSuper = user?.role === 'owner' || isSuper;
  const f = workspace?.features || {};
  const perms = user?.permissions || {};
  const has = (key) => isSuper || f[key] !== false;
  const can = (permKey) => isOwnerOrSuper || perms[permKey] !== false;

  const navItems = isHc
    ? [
        { id: 'dashboard', label: 'Clinic Dashboard', icon: LayoutDashboard },
        ...(has('patients') && can('patients') ? [{ id: 'patients', label: 'Patients', icon: Users }] : []),
        ...(has('appointments') && can('appointments') ? [{ id: 'appointments', label: 'Appointments', icon: CalendarClock }] : []),
        ...(has('prescriptions') && can('prescriptions') ? [{ id: 'prescriptions', label: 'Prescriptions (Rx)', icon: FileText }] : []),
        ...(has('inventory') && can('inventory') ? [{ id: 'inventory', label: 'Pharmacy Stock', icon: Package }] : []),
        ...(has('suppliers') && can('suppliers') ? [{ id: 'suppliers', label: 'Pharma Suppliers & POs', icon: Truck }] : []),
        ...((has('gst_invoicing') || has('pos_slip')) && can('invoices') ? [{ id: 'invoices', label: 'Billing, Slips & Khata', icon: Receipt }] : []),
        ...(can('reports') ? [{ id: 'reports', label: 'GST & CA Reports', icon: BarChart3 }] : []),
        ...(isOwnerOrSuper ? [{ id: 'settings', label: 'Clinic Settings & Team', icon: Settings }] : []),
      ]
    : [
        { id: 'dashboard', label: 'Business Dashboard', icon: LayoutDashboard },
        ...(has('inventory') && can('inventory') ? [{ id: 'inventory', label: 'Products & Stock ERP', icon: Package }] : []),
        ...(has('suppliers') && can('suppliers') ? [{ id: 'suppliers', label: 'Suppliers & Purchase Orders', icon: Truck }] : []),
        ...((has('gst_invoicing') || has('pos_slip')) && can('invoices') ? [{ id: 'invoices', label: 'POS Billing, Slips & Khata', icon: Receipt }] : []),
        ...(can('reports') ? [{ id: 'reports', label: 'GST & CA Reports', icon: BarChart3 }] : []),
        ...(isOwnerOrSuper ? [{ id: 'settings', label: 'Store Settings & Team', icon: Settings }] : []),
      ];

  const BRAND_THEMES = {
    teal: { bg: 'bg-teal-600', grad: 'from-teal-400 to-emerald-600', text: 'text-teal-400', pill: 'bg-teal-50 text-teal-700 border-teal-200' },
    indigo: { bg: 'bg-indigo-600', grad: 'from-indigo-400 to-violet-600', text: 'text-indigo-400', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    blue: { bg: 'bg-blue-600', grad: 'from-blue-400 to-sky-600', text: 'text-blue-400', pill: 'bg-blue-50 text-blue-700 border-blue-200' },
    emerald: { bg: 'bg-emerald-600', grad: 'from-emerald-400 to-green-600', text: 'text-emerald-400', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    rose: { bg: 'bg-rose-600', grad: 'from-rose-400 to-pink-600', text: 'text-rose-400', pill: 'bg-rose-50 text-rose-700 border-rose-200' },
    slate: { bg: 'bg-slate-700', grad: 'from-slate-500 to-slate-700', text: 'text-slate-300', pill: 'bg-slate-100 text-slate-700 border-slate-300' },
  };
  const theme = BRAND_THEMES[workspace?.brand_color] || BRAND_THEMES[isHc ? 'teal' : 'indigo'];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 w-64 shrink-0">
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          {workspace?.logo_url ? (
            <img src={workspace.logo_url} alt={workspace.name} className="w-9 h-9 rounded-xl object-cover bg-white shrink-0 border border-slate-700" />
          ) : (
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${theme.grad} flex items-center justify-center shadow-lg shrink-0`}>
              {isHc ? <Stethoscope className="w-5 h-5 text-white" /> : <Store className="w-5 h-5 text-white" />}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-white text-sm truncate">{workspace?.name}</div>
            <div className="text-[11px] text-slate-400 truncate">
              <span className={`font-semibold ${theme.text}`}>
                {workspace?.subtitle || (isHc ? 'Healthcare Panel' : 'Business Panel')}
              </span>
            </div>
          </div>
        </div>
        <button className="lg:hidden text-slate-400 hover:text-white" onClick={() => setMobileOpen(false)}>
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                active ? `${theme.bg} text-white shadow-md` : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 bg-slate-950/40 space-y-2.5">
        {isSuper && (
          <button
            onClick={exitWorkspace}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold bg-violet-600 hover:bg-violet-500 text-white transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Super Admin
          </button>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          </div>
          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700 shrink-0">
            {user?.role?.replace('_', ' ')}
          </span>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:flex no-print">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Super Admin Impersonation Banner */}
        {isSuper && (
          <div className="bg-violet-700 text-white px-4 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
            <div className="flex items-center gap-2 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Super Admin Mode — Managing <strong>{workspace?.name}</strong> ({workspace?.category.toUpperCase()} • {workspace?.code})
              </span>
            </div>
            <button
              onClick={exitWorkspace}
              className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-bold cursor-pointer"
            >
              ← Return to Super Admin Console
            </button>
          </div>
        )}

        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-800 capitalize">{activeTab.replace('-', ' ')}</div>
          </div>
          <div className="flex items-center gap-2.5 text-xs text-slate-500">
            {installPrompt && (
              <button
                onClick={handleInstallApp}
                className="px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Install App
              </button>
            )}
            <span
              className={`px-2.5 py-1 rounded-full font-semibold border ${
                isHc ? 'bg-teal-50 text-teal-700 border-teal-200' : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              {workspace?.code} • {isHc ? 'Healthcare' : 'Business Retailer'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
