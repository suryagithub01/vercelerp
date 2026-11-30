import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, IndianRupee, TrendingUp, AlertTriangle, Calendar, Package } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

function downloadCsv(filename, headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { workspace, settings } = useAuth();
  const cur = settings.currency_symbol || '₹';
  const today = new Date().toISOString().slice(0, 10);
  const firstOfMonth = `${today.slice(0, 7)}-01`;

  const [from, setFrom] = useState(firstOfMonth);
  const [to, setTo] = useState(today);
  const [tab, setTab] = useState('gstr1'); // 'gstr1' | 'hsn' | 'stock' | 'purchases'
  const [data, setData] = useState(() => getCachedApi(`/reports/overview?from=${firstOfMonth}&to=${today}`) || null);
  const [loading, setLoading] = useState(false);

  const load = async (f = from, t = to) => {
    setLoading(true);
    try {
      const res = await api(`/reports/overview?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(from, to);
  }, [workspace?.id]);

  const s = data?.summary || {};
  const stock = data?.stock_report || {};

  const exportGstr1 = () => {
    const rows = (data?.gstr1_invoices || []).map((r) => [
      r.invoice_number,
      r.invoice_date,
      r.customer_name,
      r.customer_gstin,
      r.taxable_value,
      r.cgst,
      r.sgst,
      r.total_gst,
      r.invoice_value,
      r.status.toUpperCase(),
    ]);
    downloadCsv(
      `GSTR1-${workspace?.code || 'ERP'}-${from}-to-${to}.csv`,
      ['Invoice No', 'Date', 'Customer/Patient', 'Buyer GSTIN', 'Taxable Value', 'CGST', 'SGST', 'Total GST', 'Invoice Value', 'Status'],
      rows
    );
  };

  const exportHsn = () => {
    const rows = (data?.gst_by_hsn || []).map((r) => [
      r.hsn_code,
      `${r.gst_rate}%`,
      r.qty,
      r.taxable_value,
      r.cgst,
      r.sgst,
      r.total_gst,
      r.total_value,
    ]);
    downloadCsv(
      `HSN-GST-Summary-${workspace?.code || 'ERP'}-${from}-to-${to}.csv`,
      ['HSN/SAC Code', 'GST Rate', 'Total Qty', 'Taxable Value', 'CGST', 'SGST', 'Total GST', 'Total Value'],
      rows
    );
  };

  const exportStock = () => {
    const list = [...(stock.low_stock || []), ...(stock.expiring_soon || [])];
    const seen = new Set();
    const unique = list.filter((x) => {
      if (seen.has(x.id)) return false;
      seen.add(x.id);
      return true;
    });
    const rows = unique.map((i) => [
      i.sku,
      i.barcode || '',
      i.name,
      i.category,
      i.batch_number || '',
      i.expiry_date || '',
      i.quantity,
      i.reorder_level,
      i.cost_price,
      i.selling_price,
    ]);
    downloadCsv(
      `LowStock-Expiry-${workspace?.code || 'ERP'}-${today}.csv`,
      ['SKU', 'Barcode', 'Name', 'Category', 'Batch', 'Expiry Date', 'Stock Qty', 'Reorder Level', 'Cost Price', 'Selling Price'],
      rows
    );
  };

  const exportPurchases = () => {
    const rows = (data?.purchases || []).map((po) => [
      po.po_number,
      po.order_date,
      po.supplier_name || '',
      po.supplier_gstin || '',
      po.subtotal,
      po.tax_total,
      po.grand_total,
      po.status,
    ]);
    downloadCsv(
      `Purchases-${workspace?.code || 'ERP'}-${from}-to-${to}.csv`,
      ['PO Number', 'Order Date', 'Supplier', 'Supplier GSTIN', 'Subtotal', 'GST', 'Grand Total', 'Status'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">GST, Sales & Stock Reports (CA Export)</h1>
          <p className="text-sm text-slate-500">
            Download GSTR-1, HSN-wise CGST/SGST summaries, profit estimates, and low-stock/expiry sheets in 1 click
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(from, to);
          }}
          className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 p-2 rounded-2xl"
        >
          <Calendar className="w-4 h-4 text-slate-400 ml-1" />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="text-xs px-2 py-1.5 rounded-lg border border-slate-200" />
          <span className="text-xs text-slate-400">to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="text-xs px-2 py-1.5 rounded-lg border border-slate-200" />
          <button type="submit" disabled={loading} className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
            {loading ? 'Loading...' : 'Apply'}
          </button>
        </form>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Net Sales</span>
            <IndianRupee className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{cur}{Number(s.total_sales || 0).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {s.invoice_count || 0} bills • Collected: {cur}{Number(s.total_collected || 0).toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Total GST (CGST+SGST)</span>
            <FileSpreadsheet className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-extrabold text-teal-700 mt-1">{cur}{Number(s.total_tax || 0).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            CGST {cur}{Number(s.cgst || 0).toLocaleString()} + SGST {cur}{Number(s.sgst || 0).toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Est. Gross Profit</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{cur}{Number(s.estimated_profit || 0).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Pending Due: {cur}{Number(s.total_due || 0).toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Stock Valuation</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{cur}{Number(stock.retail_valuation || 0).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cost: {cur}{Number(stock.cost_valuation || 0).toLocaleString()} • {stock.low_stock?.length || 0} low stock
          </div>
        </div>
      </div>

      {/* Payment Mode Breakdown */}
      {s.payment_breakdown && Object.keys(s.payment_breakdown).length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold uppercase text-slate-500 mr-2">Collection by Mode:</span>
          {Object.entries(s.payment_breakdown).map(([mode, amt]) => (
            <span key={mode} className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold">
              {mode}: <strong className="text-slate-900">{cur}{Number(amt).toLocaleString()}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Report Tabs + Export Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-slate-200/70 p-1 rounded-xl gap-1">
          {[
            { id: 'gstr1', label: 'GSTR-1 Sales Register' },
            { id: 'hsn', label: 'HSN-Wise GST Summary' },
            { id: 'stock', label: `Low Stock & Expiry (${(stock.low_stock?.length || 0) + (stock.expiring_soon?.length || 0)})` },
            { id: 'purchases', label: `Purchases (${data?.purchases?.length || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            if (tab === 'gstr1') exportGstr1();
            else if (tab === 'hsn') exportHsn();
            else if (tab === 'stock') exportStock();
            else exportPurchases();
          }}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4" /> Export Excel / CSV
        </button>
      </div>

      {/* Report Table Content */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'gstr1' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer / Buyer</th>
                  <th className="px-4 py-3">Buyer GSTIN</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">CGST</th>
                  <th className="px-4 py-3 text-right">SGST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.gstr1_invoices || []).map((r) => (
                  <tr key={r.invoice_number} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-xs">{r.invoice_number}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.invoice_date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.customer_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{r.customer_gstin}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.taxable_value.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.cgst.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.sgst.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-bold">{cur}{r.invoice_value.toFixed(2)}</td>
                  </tr>
                ))}
                {(data?.gstr1_invoices || []).length === 0 && (
                  <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400">No invoices in this date range.</td></tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'hsn' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">HSN / SAC</th>
                  <th className="px-4 py-3 text-right">GST Rate</th>
                  <th className="px-4 py-3 text-right">Total Qty</th>
                  <th className="px-4 py-3 text-right">Taxable Value</th>
                  <th className="px-4 py-3 text-right">CGST</th>
                  <th className="px-4 py-3 text-right">SGST</th>
                  <th className="px-4 py-3 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.gst_by_hsn || []).map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{r.hsn_code}</td>
                    <td className="px-4 py-3 text-right">{r.gst_rate}%</td>
                    <td className="px-4 py-3 text-right">{r.qty}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.taxable_value.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.cgst.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{cur}{r.sgst.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-bold">{cur}{r.total_value.toFixed(2)}</td>
                  </tr>
                ))}
                {(data?.gst_by_hsn || []).length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-400">No HSN data in this date range.</td></tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'stock' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">SKU / Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Batch / Expiry</th>
                  <th className="px-4 py-3 text-right">Stock / Reorder</th>
                  <th className="px-4 py-3 text-right">Alert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...(stock.low_stock || []), ...(stock.expiring_soon || [])]
                  .filter((v, i, arr) => arr.findIndex((x) => x.id === v.id) === i)
                  .map((item) => {
                    const isLow = item.quantity <= item.reorder_level;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-xs font-mono text-slate-400">{item.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">{item.category}</td>
                        <td className="px-4 py-3 text-xs font-mono">
                          {item.batch_number || '—'} {item.expiry_date ? `• Exp: ${item.expiry_date}` : ''}
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          {item.quantity} / {item.reorder_level}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isLow ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>
                            <AlertTriangle className="w-3 h-3" /> {isLow ? 'Low Stock' : 'Expiring Soon'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                {((stock.low_stock?.length || 0) + (stock.expiring_soon?.length || 0)) === 0 && (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-emerald-600 font-medium">All stock levels and expiry dates look healthy!</td></tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'purchases' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">PO #</th>
                  <th className="px-4 py-3">Order Date</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.purchases || []).map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-bold text-xs">{po.po_number}</td>
                    <td className="px-4 py-3 text-xs">{po.order_date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{po.supplier_name || '—'}</td>
                    <td className="px-4 py-3 text-right">{cur}{Number(po.subtotal).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{cur}{Number(po.tax_total).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-bold">{cur}{Number(po.grand_total).toFixed(2)}</td>
                    <td className="px-4 py-3 uppercase text-xs font-bold">{po.status}</td>
                  </tr>
                ))}
                {(data?.purchases || []).length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-400">No purchase orders in this date range.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
