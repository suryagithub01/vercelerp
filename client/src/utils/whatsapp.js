// White-label 1-click WhatsApp utility (uses tenant's own branding only — zero third-party watermarks)

export function formatWhatsAppPhone(rawPhone = '') {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  // Default to India (+91) if 10-digit mobile number without country code
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function openWhatsApp(phone, message) {
  const cleanPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function buildPurchaseOrderMessage(po, settings) {
  const cur = settings.currency_symbol || '₹';
  const lines = [
    `*PURCHASE ORDER — ${settings.business_name}*`,
    settings.gstin ? `GSTIN: ${settings.gstin}` : '',
    `PO #: *${po.po_number}*`,
    `Date: ${po.order_date}${po.expected_date ? ` | Expected: ${po.expected_date}` : ''}`,
    `To: ${po.supplier_name}`,
    '',
    '*Order Items:*',
    ...(po.items || []).map(
      (it, idx) => `${idx + 1}. ${it.item_name} — Qty: *${it.quantity}* × ${cur}${Number(it.unit_cost).toFixed(2)} (GST ${it.gst_rate}%)`
    ),
    '',
    `Subtotal: ${cur}${Number(po.subtotal).toFixed(2)}`,
    `Total GST: ${cur}${Number(po.tax_total).toFixed(2)}`,
    `*Grand Total: ${cur}${Number(po.grand_total).toFixed(2)}*`,
    po.notes ? `\nNotes: ${po.notes}` : '',
    '',
    settings.address ? `Delivery Address: ${settings.address}` : '',
    settings.phone ? `Contact: ${settings.phone}` : '',
    'Please confirm availability and dispatch timeline. Thank you!',
  ];
  return lines.filter((l) => l !== '').join('\n');
}

export function buildAppointmentMessage(apt, settings) {
  const statusLabel = {
    scheduled: 'Confirmed / Scheduled',
    checked_in: 'Checked-In (Waiting for Doctor)',
    completed: 'Completed',
    cancelled: 'Cancelled',
  }[apt.status] || apt.status;

  const lines = [
    `*APPOINTMENT UPDATE — ${settings.business_name}*`,
    `Hello *${apt.patient_name}*,`,
    '',
    `Status: *${statusLabel}*`,
    `Doctor: *${apt.doctor_name}*${apt.specialization ? ` (${apt.specialization})` : ''}`,
    `Date: *${apt.appointment_date}*`,
    `Time: *${apt.appointment_time}*`,
    apt.reason ? `Reason: ${apt.reason}` : '',
    '',
    settings.address ? `Clinic Address: ${settings.address}` : '',
    settings.phone ? `Helpline: ${settings.phone}` : '',
    settings.print_footer || `Thank you for choosing ${settings.business_name}.`,
  ];
  return lines.filter((l) => l !== '').join('\n');
}

export function buildPrescriptionMessage(rx, settings) {
  const lines = [
    `*PRESCRIPTION (Rx) — ${settings.business_name}*`,
    settings.reg_number ? `Reg No: ${settings.reg_number}` : '',
    `Rx #: *${rx.rx_number}* | Date: ${new Date(rx.created_at).toLocaleDateString()}`,
    `Patient: *${rx.patient_name}* (${rx.patient_code || ''})`,
    `Doctor: *${rx.doctor_name}*`,
    '',
    `Diagnosis: *${rx.diagnosis}*`,
    rx.vitals ? `Vitals: ${rx.vitals}` : '',
    '',
    '*Prescribed Medicines:*',
    ...(rx.items || []).map(
      (it, idx) =>
        `${idx + 1}. *${it.medicine_name}* — ${[it.dosage, it.frequency, it.duration].filter(Boolean).join(' | ')} (Qty: ${it.quantity})`
    ),
    rx.notes ? `\nClinical Advice: ${rx.notes}` : '',
    '',
    settings.phone ? `Clinic Phone: ${settings.phone}` : '',
    settings.print_footer || `Get well soon — ${settings.business_name}`,
  ];
  return lines.filter((l) => l !== '').join('\n');
}

export function buildInvoiceMessage(inv, settings, isReminder = false) {
  const cur = settings.currency_symbol || '₹';
  const cgst = Number(inv.tax_total) / 2;
  const sgst = Number(inv.tax_total) / 2;
  const balance = Math.max(0, Number(inv.grand_total) - Number(inv.paid_amount));

  const header = isReminder
    ? `*PAYMENT REMINDER — ${settings.business_name}*`
    : `*GST BILL / RECEIPT SLIP — ${settings.business_name}*`;

  const lines = [
    header,
    settings.gstin ? `GSTIN: ${settings.gstin}` : '',
    `Invoice #: *${inv.invoice_number}*`,
    `Date: ${new Date(inv.created_at).toLocaleDateString()}`,
    `Customer: *${inv.customer_name}*`,
    '',
    '*Items:*',
    ...(inv.items || []).map(
      (it, idx) =>
        `${idx + 1}. ${it.description} (${it.quantity} × ${cur}${Number(it.unit_price).toFixed(2)}) = *${cur}${Number(it.line_total).toFixed(2)}*`
    ),
    '',
    `Subtotal: ${cur}${Number(inv.subtotal).toFixed(2)}`,
    `CGST: ${cur}${cgst.toFixed(2)} | SGST: ${cur}${sgst.toFixed(2)}`,
    Number(inv.discount) > 0 ? `Discount: -${cur}${Number(inv.discount).toFixed(2)}` : '',
    `*Grand Total: ${cur}${Number(inv.grand_total).toFixed(2)}*`,
    `Paid (${inv.payment_method}): ${cur}${Number(inv.paid_amount).toFixed(2)}`,
    balance > 0 ? `*Balance Due: ${cur}${balance.toFixed(2)}*` : 'Status: *PAID*',
    '',
    settings.phone ? `Contact: ${settings.phone}` : '',
    settings.print_footer || `Thank you for choosing ${settings.business_name}!`,
  ];
  return lines.filter((l) => l !== '').join('\n');
}
