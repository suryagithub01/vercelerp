import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Printer, X, FileText, Receipt, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { openWhatsApp, buildInvoiceMessage } from '../utils/whatsapp.js';

export default function PrintInvoice({ invoice, initialMode = 'invoice', onClose }) {
  const { settings } = useAuth();
  const [mode, setMode] = useState(initialMode); // 'invoice' (A4 GST Tax Invoice) | 'slip' (80mm Thermal POS Slip)
  const [upiQrUrl, setUpiQrUrl] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, invoice]);

  const netTotal = invoice ? Math.max(0, Number(invoice.grand_total) - Number(invoice.returned_amount || 0)) : 0;
  const balanceDue = invoice ? Math.max(0, netTotal - Number(invoice.paid_amount)) : 0;
  const upiAmount = balanceDue > 0.01 ? balanceDue : netTotal;

  useEffect(() => {
    let active = true;
    const upiId = (settings?.upi_id || '').trim();
    if (!invoice || !upiId || upiAmount <= 0) {
      setUpiQrUrl('');
      return;
    }
    const payeeName = encodeURIComponent((settings.upi_name || settings.business_name || 'Merchant').slice(0, 40));
    const note = encodeURIComponent(`Bill ${invoice.invoice_number}`);
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${payeeName}&am=${upiAmount.toFixed(2)}&cu=INR&tn=${note}`;
    QRCode.toDataURL(upiUri, { width: 160, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setUpiQrUrl(url); })
      .catch(() => { if (active) setUpiQrUrl(''); });
    return () => { active = false; };
  }, [invoice?.id, settings?.upi_id, settings?.upi_name, settings?.business_name, upiAmount]);

  if (!invoice) return null;
  const cur = settings.currency_symbol || '₹';
  const cgst = Number(invoice.tax_total) / 2;
  const sgst = Number(invoice.tax_total) / 2;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full overflow-hidden print:shadow-none print:rounded-none ${
          mode === 'slip' ? 'max-w-md print:max-w-[80mm]' : 'max-w-3xl print:max-w-none'
        }`}
      >
        {/* Top Toolbar (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200 no-print">
          <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            <button
              onClick={() => setMode('invoice')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                mode === 'invoice' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> A4 GST Invoice
            </button>
            <button
              onClick={() => setMode('slip')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                mode === 'slip' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" /> 80mm POS Slip
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => openWhatsApp(invoice.customer_phone, buildInvoiceMessage(invoice, settings, false))}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print {mode === 'slip' ? 'Slip' : 'GST Invoice'}
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODE 1: FULL A4 GST TAX INVOICE */}
        {mode === 'invoice' ? (
          <div className="print-area p-8 print:p-6 text-slate-900">
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-5">
              <div className="flex items-start gap-3">
                {settings.logo_url && (
                  <img src={settings.logo_url} alt={settings.business_name} className="w-14 h-14 rounded-xl object-contain border border-slate-200" />
                )}
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">{settings.business_name}</h1>
                  {settings.clinic_subtitle && <p className="text-xs text-slate-500">{settings.clinic_subtitle}</p>}
                  {settings.address && <p className="text-xs text-slate-600 mt-1">{settings.address}</p>}
                  <p className="text-xs text-slate-600">
                    {settings.phone ? `Phone: ${settings.phone} • ` : ''}
                    {settings.email ? `${settings.email} • ` : ''}
                    GSTIN: <span className="font-mono font-bold text-slate-900">{settings.gstin || 'N/A'}</span>
                  </p>
                  {settings.reg_number && (
                    <p className="text-xs text-slate-500">Reg / License No: <span className="font-mono font-semibold">{settings.reg_number}</span></p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold tracking-wide text-indigo-700 uppercase">GST TAX INVOICE</div>
                <div className="text-sm font-mono font-bold mt-1">{invoice.invoice_number}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Date: {new Date(invoice.created_at).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 text-xs">
              <div>
                <div className="text-slate-400 uppercase font-semibold">Billed To</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{invoice.customer_name}</div>
                {invoice.patient_code && <div className="text-slate-500">Patient ID: {invoice.patient_code}</div>}
                {invoice.customer_phone && <div className="text-slate-600">Phone: {invoice.customer_phone}</div>}
                {invoice.customer_gstin && (
                  <div className="text-slate-700 font-mono">Buyer GSTIN: {invoice.customer_gstin}</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-slate-400 uppercase font-semibold">Payment Summary</div>
                <div className="text-sm font-bold uppercase mt-0.5">{invoice.status}</div>
                <div className="text-slate-600">Mode: {invoice.payment_method}</div>
                <div className="text-slate-600">
                  Paid: {cur}
                  {Number(invoice.paid_amount).toFixed(2)}
                </div>
              </div>
            </div>

            <table className="w-full text-xs sm:text-sm border-collapse mb-5">
              <thead>
                <tr className="border-y border-slate-300 text-left text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Item / Service</th>
                  <th className="py-2 pr-2">HSN/SAC</th>
                  <th className="py-2 pr-2 text-right">Qty</th>
                  <th className="py-2 pr-2 text-right">Rate</th>
                  <th className="py-2 pr-2 text-right">GST %</th>
                  <th className="py-2 pr-2 text-right">Tax Amt</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(invoice.items || []).map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="py-2 pr-2 text-slate-500">{idx + 1}</td>
                    <td className="py-2 pr-2 font-medium text-slate-900">
                      {item.description}
                      {item.sku && <span className="ml-1.5 text-[11px] font-mono text-slate-400">({item.sku})</span>}
                    </td>
                    <td className="py-2 pr-2 font-mono text-xs text-slate-500">{item.hsn_code || '—'}</td>
                    <td className="py-2 pr-2 text-right">{item.quantity}</td>
                    <td className="py-2 pr-2 text-right">
                      {cur}
                      {Number(item.unit_price).toFixed(2)}
                    </td>
                    <td className="py-2 pr-2 text-right">{item.gst_rate}%</td>
                    <td className="py-2 pr-2 text-right">
                      {cur}
                      {Number(item.tax_amount).toFixed(2)}
                    </td>
                    <td className="py-2 text-right font-semibold">
                      {cur}
                      {Number(item.line_total).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-80 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal</span>
                  <span>
                    {cur}
                    {Number(invoice.subtotal).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>CGST (50% of GST)</span>
                  <span>
                    {cur}
                    {cgst.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>SGST (50% of GST)</span>
                  <span>
                    {cur}
                    {sgst.toFixed(2)}
                  </span>
                </div>
                {Number(invoice.discount) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>
                      -{cur}
                      {Number(invoice.discount).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-300 pt-2">
                  <span>Grand Total</span>
                  <span>
                    {cur}
                    {Number(invoice.grand_total).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Balance Due</span>
                  <span className={balanceDue > 0 ? 'font-bold text-rose-600' : 'font-semibold text-emerald-600'}>
                    {cur}
                    {balanceDue.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex items-end justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-3">
                {upiQrUrl && (
                  <div className="border border-slate-200 rounded-xl p-2 bg-white text-center shrink-0">
                    <img src={upiQrUrl} alt="Pay via UPI QR" className="w-24 h-24 mx-auto" />
                    <div className="text-[10px] font-bold text-slate-800 mt-1">Scan & Pay via UPI</div>
                    <div className="text-[9px] font-mono text-slate-500">{settings.upi_id}</div>
                    <div className="text-[10px] font-extrabold text-indigo-700">{cur}{upiAmount.toFixed(2)}</div>
                  </div>
                )}
                <div>
                  {Number(invoice.returned_amount || 0) > 0 && (
                    <div className="mb-1 font-semibold text-amber-700">
                      Credit Note / Returned: -{cur}{Number(invoice.returned_amount).toFixed(2)}
                    </div>
                  )}
                  {invoice.notes && <div className="mb-1">Notes: {invoice.notes}</div>}
                  <div>{settings.print_footer || `Thank you for choosing ${settings.business_name}.`}</div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="w-40 border-b border-slate-400 mb-1 ml-auto" />
                <div className="font-semibold text-slate-700">For {settings.business_name}</div>
                <div className="text-[10px]">Authorized Signatory</div>
              </div>
            </div>
          </div>
        ) : (
          /* MODE 2: 80mm THERMAL POS RECEIPT / SLIP */
          <div className="print-area print-area-slip p-6 font-mono text-xs text-slate-900 bg-white max-w-[360px] mx-auto">
            <div className="text-center border-b border-dashed border-slate-400 pb-3 mb-3">
              {settings.logo_url && (
                <img src={settings.logo_url} alt={settings.business_name} className="w-12 h-12 mx-auto mb-1.5 object-contain" />
              )}
              <div className="text-base font-extrabold uppercase">{settings.business_name}</div>
              {settings.clinic_subtitle && <div className="text-[10px] text-slate-500">{settings.clinic_subtitle}</div>}
              {settings.address && <div className="text-[11px] text-slate-600 mt-0.5">{settings.address}</div>}
              {settings.phone && <div className="text-[11px] text-slate-600">Tel: {settings.phone}</div>}
              {settings.gstin && <div className="text-[11px] font-bold mt-0.5">GSTIN: {settings.gstin}</div>}
              {settings.reg_number && <div className="text-[10px] text-slate-600">Reg: {settings.reg_number}</div>}
            </div>

            <div className="flex justify-between text-[11px] mb-1">
              <span>SLIP #: <strong>{invoice.invoice_number}</strong></span>
              <span>{new Date(invoice.created_at).toLocaleDateString()}</span>
            </div>
            <div className="flex justify-between text-[11px] border-b border-dashed border-slate-400 pb-2 mb-2">
              <span>TO: {invoice.customer_name}</span>
              <span>{invoice.payment_method}</span>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between font-bold text-[11px]">
                <span>ITEM</span>
                <span>QTY × RATE = AMT</span>
              </div>
              {(invoice.items || []).map((it, idx) => (
                <div key={it.id || idx} className="text-[11px]">
                  <div className="font-semibold truncate">{it.description}</div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {it.quantity} × {cur}
                      {Number(it.unit_price).toFixed(2)} (GST {it.gst_rate}%)
                    </span>
                    <span className="font-bold text-slate-900">
                      {cur}
                      {Number(it.line_total).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>Taxable Subtotal</span>
                <span>
                  {cur}
                  {Number(invoice.subtotal).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>CGST</span>
                <span>
                  {cur}
                  {cgst.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>SGST</span>
                <span>
                  {cur}
                  {sgst.toFixed(2)}
                </span>
              </div>
              {Number(invoice.discount) > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>
                    -{cur}
                    {Number(invoice.discount).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold pt-1 border-t border-slate-300">
                <span>NET PAYABLE</span>
                <span>
                  {cur}
                  {Number(invoice.grand_total).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Paid ({invoice.status.toUpperCase()})</span>
                <span>
                  {cur}
                  {Number(invoice.paid_amount).toFixed(2)}
                </span>
              </div>
              {balanceDue > 0 && (
                <div className="flex justify-between font-bold text-rose-700">
                  <span>Balance Due</span>
                  <span>
                    {cur}
                    {balanceDue.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            {upiQrUrl && (
              <div className="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
                <img src={upiQrUrl} alt="UPI QR" className="w-28 h-28 mx-auto" />
                <div className="text-[10px] font-bold text-slate-900">SCAN TO PAY {cur}{upiAmount.toFixed(2)}</div>
                <div className="text-[9px] text-slate-500">{settings.upi_id}</div>
              </div>
            )}

            <div className="text-center text-[11px] text-slate-500 pt-1">
              <div className="font-semibold text-slate-700">{settings.print_footer || `*** THANK YOU — ${settings.business_name} ***`}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
