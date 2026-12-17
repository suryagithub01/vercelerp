import React, { useEffect, useState } from 'react';
import {
  Users,
  CalendarClock,
  IndianRupee,
  Package,
  AlertTriangle,
  Clock,
  Receipt,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

const PIE_COLORS = ['#0d9488', '#4f46e5', '#f59e0b', '#ec4899', '#10b981'];

export default function Dashboard({ setActiveTab }) {
  const { workspace, settings } = useAuth();
  const [data, setData] = useState(() => getCachedApi('/dashboard'));
  const [loading, setLoading] = useState(() => !getCachedApi('/dashboard'));
  const cur = settings.currency_symbol || '₹';
  const isHc = workspace?.category === 'healthcare';

  useEffect(() => {
    const cached = getCachedApi('/dashboard');
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    api('/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, [workspace?.id]);

  if (loading || !data) {
    return <div className="text-sm text-slate-500 py-12 text-center">Loading workspace analytics...</div>;
  }

  const { kpis, lowStockItems, expiringItems, upcomingAppointments, recentInvoices, revenueByDay, stockByCategory } = data;

  const statCards = isHc
    ? [
        {
          label: 'Clinic Revenue',
          value: `${cur}${kpis.totalRevenue.toLocaleString('en-IN')}`,
          sub: `Collected: ${cur}${kpis.collectedRevenue.toLocaleString('en-IN')}`,
          icon: IndianRupee,
          tone: 'bg-teal-50 text-teal-600',
          tab: 'invoices',
        },
        {
          label: 'Registered Patients',
          value: kpis.totalPatients,
          sub: `${kpis.todayAppointments} appointments today`,
          icon: Users,
          tone: 'bg-sky-50 text-sky-600',
          tab: 'patients',
        },
        {
          label: 'Pharmacy Stock Value',
          value: `${cur}${kpis.stockRetailValue.toLocaleString('en-IN')}`,
          sub: `${kpis.totalSkus} medicines • ${kpis.totalUnits} units`,
          icon: Package,
          tone: 'bg-emerald-50 text-emerald-600',
          tab: 'inventory',
        },
        {
          label: 'Pending Prescriptions',
          value: `${kpis.pendingPrescriptions} Rx`,
          sub: `${kpis.lowStockCount} low stock • ${kpis.expiringCount} expiring`,
          icon: AlertTriangle,
          tone: 'bg-amber-50 text-amber-600',
          tab: 'prescriptions',
        },
      ]
    : [
        {
          label: 'Total Sales Revenue',
          value: `${cur}${kpis.totalRevenue.toLocaleString('en-IN')}`,
          sub: `${kpis.invoiceCount} GST invoices • Collected ${cur}${kpis.collectedRevenue.toLocaleString('en-IN')}`,
          icon: IndianRupee,
          tone: 'bg-indigo-50 text-indigo-600',
          tab: 'invoices',
        },
        {
          label: 'Stock Value (Retail)',
          value: `${cur}${kpis.stockRetailValue.toLocaleString('en-IN')}`,
          sub: `Cost Value: ${cur}${kpis.stockCostValue.toLocaleString('en-IN')}`,
          icon: Package,
          tone: 'bg-emerald-50 text-emerald-600',
          tab: 'inventory',
        },
        {
          label: 'Active Products / SKUs',
          value: `${kpis.totalSkus} SKUs`,
          sub: `${kpis.totalUnits} total units in warehouse`,
          icon: Receipt,
          tone: 'bg-violet-50 text-violet-600',
          tab: 'inventory',
        },
        {
          label: 'Reorder & PO Alerts',
          value: `${kpis.lowStockCount} Low • ${kpis.openPOs} PO`,
          sub: `${kpis.expiringCount} batches expiring within 30d`,
          icon: AlertTriangle,
          tone: 'bg-amber-50 text-amber-600',
          tab: 'suppliers',
        },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isHc ? `${workspace?.name} — Clinic Dashboard` : `${workspace?.name} — Retail & Stock Dashboard`}
          </h1>
          <p className="text-sm text-slate-500">
            {isHc
              ? 'Live overview of patients, appointments, prescriptions, and pharmacy stock'
              : 'Live overview of retail sales, GST billing, warehouse stock, and supplier POs'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isHc ? (
            <>
              <button
                onClick={() => setActiveTab('appointments')}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                + Book Appointment
              </button>
              <button
                onClick={() => setActiveTab('prescriptions')}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                + Write Rx
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveTab('invoices')}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                + POS GST Bill / Slip
              </button>
              <button
                onClick={() => setActiveTab('suppliers')}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                + Purchase Order
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Actions Strip for Effortless Daily Workflows */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(isHc
          ? [
              { title: 'New GST Bill / Slip', desc: 'Create clinic invoice or 80mm slip', tab: 'invoices', accent: 'border-teal-200 hover:border-teal-400 bg-teal-50/40' },
              { title: 'Manage Patients', desc: 'Register or view patient profile', tab: 'patients', accent: 'border-sky-200 hover:border-sky-400 bg-sky-50/40' },
              { title: 'Appointments Queue', desc: 'Book & update status via dropdown', tab: 'appointments', accent: 'border-amber-200 hover:border-amber-400 bg-amber-50/40' },
              { title: 'CSV Export & Backup', desc: 'Download structured CSV or JSON', tab: 'settings', accent: 'border-slate-200 hover:border-slate-400 bg-white' },
            ]
          : [
              { title: 'New POS GST Bill', desc: 'Fast billing & 80mm thermal slip', tab: 'invoices', accent: 'border-indigo-200 hover:border-indigo-400 bg-indigo-50/40' },
              { title: 'Inventory & Stock', desc: 'Update SKUs, batches & prices', tab: 'inventory', accent: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/40' },
              { title: 'Suppliers & POs', desc: 'Create purchase orders & receive', tab: 'suppliers', accent: 'border-amber-200 hover:border-amber-400 bg-amber-50/40' },
              { title: 'CSV Export & Backup', desc: 'Download structured CSV or JSON', tab: 'settings', accent: 'border-slate-200 hover:border-slate-400 bg-white' },
            ]
        ).map((qa) => (
          <button
            key={qa.title}
            type="button"
            onClick={() => setActiveTab(qa.tab)}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${qa.accent}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">{qa.title}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">{qa.desc}</div>
          </button>
        ))}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              onClick={() => setActiveTab(card.tab)}
              className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-300 hover:shadow-md transition cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-slate-700 transition" />
              </div>
              <div className="text-xs font-medium text-slate-500">{card.label}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{card.value}</div>
              <div className="text-xs text-slate-500 mt-1">{card.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200">
          <h2 className="font-semibold text-slate-900">7-Day Revenue Trend</h2>
          <p className="text-xs text-slate-500 mb-4">Daily GST billed sales in this workspace</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => `${cur}${Number(val).toFixed(2)}`} />
                <Bar dataKey="revenue" name="Revenue" fill={isHc ? '#0d9488' : '#4f46e5'} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <h2 className="font-semibold text-slate-900">Stock Value by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Current inventory breakdown</p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stockByCategory} dataKey="value" nameKey="category" cx="50%" cy="50%" innerRadius={46} outerRadius={74} paddingAngle={3}>
                  {stockByCategory.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => `${cur}${Number(val).toFixed(0)}`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {stockByCategory.map((c, idx) => (
              <div key={c.category} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  {c.category} ({c.units})
                </span>
                <span className="font-semibold text-slate-800">
                  {cur}
                  {Number(c.value).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" /> Low-Stock Alerts
            </h3>
            <button onClick={() => setActiveTab('suppliers')} className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer">
              Restock PO →
            </button>
          </div>
          {lowStockItems.length === 0 ? (
            <p className="text-xs text-slate-400">All items are above reorder level.</p>
          ) : (
            <div className="space-y-2.5">
              {lowStockItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-semibold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500">{item.sku} • Min: {item.reorder_level}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 shrink-0">
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-rose-500" /> Expiring Within 30 Days
            </h3>
            <button onClick={() => setActiveTab('inventory')} className="text-xs text-teal-600 font-medium hover:underline cursor-pointer">
              View Stock →
            </button>
          </div>
          {expiringItems.length === 0 ? (
            <p className="text-xs text-slate-400">No batches expiring soon.</p>
          ) : (
            <div className="space-y-2.5">
              {expiringItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-semibold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500">Batch: {item.batch_number || '—'} • Qty: {item.quantity}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-600 text-white shrink-0">
                    {item.expiry_date}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {isHc ? (
          <div className="bg-white p-6 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-teal-600" /> Upcoming Appointments
              </h3>
              <button onClick={() => setActiveTab('appointments')} className="text-xs text-teal-600 font-medium hover:underline cursor-pointer">
                Schedule →
              </button>
            </div>
            {upcomingAppointments.length === 0 ? (
              <p className="text-xs text-slate-400">No upcoming appointments.</p>
            ) : (
              <div className="space-y-2.5">
                {upcomingAppointments.map((apt) => (
                  <div key={apt.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-semibold text-slate-900 truncate">{apt.patient_name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {apt.doctor_name} • {apt.appointment_date} {apt.appointment_time}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-teal-100 text-teal-700 shrink-0">
                      {apt.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white p-6 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-indigo-600" /> Recent GST Bills & Slips
              </h3>
              <button onClick={() => setActiveTab('invoices')} className="text-xs text-indigo-600 font-medium hover:underline cursor-pointer">
                All Bills →
              </button>
            </div>
            {recentInvoices.length === 0 ? (
              <p className="text-xs text-slate-400">No invoices yet.</p>
            ) : (
              <div className="space-y-2.5">
                {recentInvoices.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-semibold text-slate-900 truncate">{inv.customer_name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{inv.invoice_number}</div>
                    </div>
                    <span className="text-xs font-bold text-slate-900 shrink-0">
                      {cur}
                      {Number(inv.grand_total).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
