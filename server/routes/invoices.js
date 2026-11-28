import { Router } from 'express';
import { db, nextCode } from '../db.js';
import { requireAuth, requireWorkspace } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace);

async function hydrateInvoice(inv) {
  if (!inv) return null;
  const items = await db.all(
    `SELECT ii.*, i.sku
     FROM invoice_items ii
     LEFT JOIN inventory i ON i.id = ii.inventory_id
     WHERE ii.invoice_id = ?`,
    [inv.id]
  );
  return { ...inv, items };
}

router.get('/', async (req, res) => {
  const { status = '' } = req.query;
  const clauses = ['inv.workspace_id = ?'];
  const params = [req.workspaceId];
  if (status && status !== 'all') {
    clauses.push('inv.status = ?');
    params.push(status);
  }
  const [rows, allItems] = await Promise.all([
    db.all(
      `SELECT inv.*, p.patient_code, u.name as created_by_name
       FROM invoices inv
       LEFT JOIN patients p ON p.id = inv.patient_id
       LEFT JOIN users u ON u.id = inv.created_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY inv.id DESC`,
      params
    ),
    db.all(
      `SELECT ii.*, i.sku
       FROM invoice_items ii
       JOIN invoices inv ON inv.id = ii.invoice_id
       LEFT JOIN inventory i ON i.id = ii.inventory_id
       WHERE inv.workspace_id = ?`,
      [req.workspaceId]
    ),
  ]);
  const itemsByInv = new Map();
  for (const it of allItems) {
    const k = Number(it.invoice_id);
    if (!itemsByInv.has(k)) itemsByInv.set(k, []);
    itemsByInv.get(k).push(it);
  }
  res.json(rows.map((r) => ({ ...r, items: itemsByInv.get(Number(r.id)) || [] })));
});

router.post('/', async (req, res) => {
  const {
    patient_id = null,
    customer_name = '',
    customer_phone = '',
    customer_gstin = '',
    prescription_id = null,
    discount = 0,
    paid_amount,
    payment_method = 'UPI',
    notes = '',
    deduct_stock = true,
    items = [],
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one line item is required' });
  }

  const invoiceType = req.workspace.category === 'healthcare' ? 'clinic' : 'business';
  let resolvedName = customer_name.trim();
  let resolvedPhone = customer_phone.trim();
  if (patient_id && invoiceType === 'clinic') {
    const patient = await db.get('SELECT name, phone FROM patients WHERE id = ? AND workspace_id = ?', [patient_id, req.workspaceId]);
    if (patient) {
      if (!resolvedName) resolvedName = patient.name;
      if (!resolvedPhone) resolvedPhone = patient.phone;
    }
  }
  if (!resolvedName) {
    return res.status(400).json({ error: 'Customer or patient name is required' });
  }

  let shouldDeduct = Boolean(deduct_stock);
  if (prescription_id) {
    const rx = await db.get('SELECT status FROM prescriptions WHERE id = ? AND workspace_id = ?', [prescription_id, req.workspaceId]);
    if (rx && rx.status === 'dispensed') {
      shouldDeduct = false;
    }
  }

  let subtotal = 0;
  let taxTotal = 0;
  const preparedLines = [];

  for (const raw of items) {
    const qty = Math.max(1, Number(raw.quantity) || 1);
    const unitPrice = Number(raw.unit_price) || 0;
    const gstRate = Number(raw.gst_rate) || 0;
    const base = qty * unitPrice;
    const taxAmt = (base * gstRate) / 100;
    subtotal += base;
    taxTotal += taxAmt;

    if (shouldDeduct && raw.inventory_id) {
      const invItem = await db.get('SELECT id, name, quantity FROM inventory WHERE id = ? AND workspace_id = ?', [
        raw.inventory_id,
        req.workspaceId,
      ]);
      if (invItem && Number(invItem.quantity) < qty) {
        return res.status(400).json({
          error: `Insufficient stock for ${invItem.name} (Available: ${invItem.quantity}, Requested: ${qty})`,
        });
      }
    }

    preparedLines.push({
      inventory_id: raw.inventory_id || null,
      description: (raw.description || 'Item').trim(),
      hsn_code: (raw.hsn_code || '').trim(),
      quantity: qty,
      unit_price: unitPrice,
      gst_rate: gstRate,
      tax_amount: Number(taxAmt.toFixed(2)),
      line_total: Number((base + taxAmt).toFixed(2)),
    });
  }

  const disc = Math.max(0, Number(discount) || 0);
  const grandTotal = Math.max(0, Number((subtotal + taxTotal - disc).toFixed(2)));
  const paid = paid_amount !== undefined ? Math.min(grandTotal, Math.max(0, Number(paid_amount) || 0)) : grandTotal;
  const status = paid >= grandTotal ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  const prefix = invoiceType === 'clinic' ? `CLN-${new Date().getFullYear()}` : `INV-${new Date().getFullYear()}`;
  const invoiceNumber = await nextCode('invoices', prefix, req.workspaceId);

  const invoiceId = await db.insert(
    `INSERT INTO invoices (
      workspace_id, invoice_number, invoice_type, patient_id, customer_name, customer_phone, customer_gstin, prescription_id,
      subtotal, tax_total, discount, grand_total, paid_amount, payment_method, status, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.workspaceId,
      invoiceNumber,
      invoiceType,
      patient_id || null,
      resolvedName,
      resolvedPhone,
      customer_gstin.trim().toUpperCase(),
      prescription_id || null,
      Number(subtotal.toFixed(2)),
      Number(taxTotal.toFixed(2)),
      disc,
      grandTotal,
      paid,
      payment_method,
      status,
      notes.trim(),
      req.user.id,
    ]
  );

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const line of preparedLines) {
    await db.insert(
      `INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [invoiceId, line.inventory_id, line.description, line.hsn_code, line.quantity, line.unit_price, line.gst_rate, line.tax_amount, line.line_total]
    );
    if (shouldDeduct && line.inventory_id) {
      await db.run('UPDATE inventory SET quantity = quantity - ?, updated_at = ? WHERE id = ? AND workspace_id = ?', [
        line.quantity,
        now,
        line.inventory_id,
        req.workspaceId,
      ]);
      await db.insert(
        `INSERT INTO stock_movements (workspace_id, inventory_id, change_qty, reason, reference_type, reference_id, user_id)
         VALUES (?, ?, ?, ?, 'invoice', ?, ?)`,
        [req.workspaceId, line.inventory_id, -line.quantity, `Sold on ${invoiceNumber}`, invoiceId, req.user.id]
      );
    }
  }

  if (prescription_id && shouldDeduct) {
    await db.run("UPDATE prescriptions SET status = 'dispensed' WHERE id = ? AND workspace_id = ?", [prescription_id, req.workspaceId]);
  }

  const created = await db.get(
    `SELECT inv.*, p.patient_code, u.name as created_by_name
     FROM invoices inv
     LEFT JOIN patients p ON p.id = inv.patient_id
     LEFT JOIN users u ON u.id = inv.created_by
     WHERE inv.id = ?`,
    [invoiceId]
  );
  res.status(201).json(await hydrateInvoice(created));
});

router.post('/:id/payment', async (req, res) => {
  const inv = await db.get('SELECT * FROM invoices WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!inv) return res.status(404).json({ error: 'Invoice not found' });

  const { amount, payment_method } = req.body || {};
  const add = Number(amount) || 0;
  if (add <= 0) return res.status(400).json({ error: 'Payment amount must be greater than zero' });

  const newPaid = Math.min(Number(inv.grand_total), Number((Number(inv.paid_amount) + add).toFixed(2)));
  const newStatus = newPaid >= Number(inv.grand_total) ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

  await db.run('UPDATE invoices SET paid_amount = ?, status = ?, payment_method = ? WHERE id = ?', [
    newPaid,
    newStatus,
    payment_method || inv.payment_method,
    inv.id,
  ]);

  const updated = await db.get(
    `SELECT inv.*, p.patient_code, u.name as created_by_name
     FROM invoices inv
     LEFT JOIN patients p ON p.id = inv.patient_id
     LEFT JOIN users u ON u.id = inv.created_by
     WHERE inv.id = ?`,
    [inv.id]
  );
  res.json(await hydrateInvoice(updated));
});

router.delete('/:id', async (req, res) => {
  const info = await db.run('DELETE FROM invoices WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Invoice not found' });
  res.json({ deleted: true });
});

export default router;
