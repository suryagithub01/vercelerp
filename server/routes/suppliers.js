import { Router } from 'express';
import { db, nextCode } from '../db.js';
import { requireAuth, requireWorkspace } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace);

router.get('/suppliers', async (req, res) => {
  const rows = await db.all('SELECT * FROM suppliers WHERE workspace_id = ? ORDER BY id DESC', [req.workspaceId]);
  res.json(rows);
});

router.post('/suppliers', async (req, res) => {
  const { name, contact_person = '', phone = '', email = '', gstin = '', address = '' } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Supplier name is required' });
  const id = await db.insert(
    'INSERT INTO suppliers (workspace_id, name, contact_person, phone, email, gstin, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.workspaceId, name.trim(), contact_person.trim(), phone.trim(), email.trim(), gstin.trim().toUpperCase(), address.trim()]
  );
  res.status(201).json(await db.get('SELECT * FROM suppliers WHERE id = ?', [id]));
});

router.put('/suppliers/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM suppliers WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!existing) return res.status(404).json({ error: 'Supplier not found' });
  const { name, contact_person, phone, email, gstin, address } = req.body || {};
  await db.run(
    'UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, gstin = ?, address = ? WHERE id = ? AND workspace_id = ?',
    [
      name !== undefined ? String(name).trim() : existing.name,
      contact_person !== undefined ? String(contact_person).trim() : existing.contact_person,
      phone !== undefined ? String(phone).trim() : existing.phone,
      email !== undefined ? String(email).trim() : existing.email,
      gstin !== undefined ? String(gstin).trim().toUpperCase() : existing.gstin,
      address !== undefined ? String(address).trim() : existing.address,
      req.params.id,
      req.workspaceId,
    ]
  );
  res.json(await db.get('SELECT * FROM suppliers WHERE id = ?', [req.params.id]));
});

router.delete('/suppliers/:id', async (req, res) => {
  const info = await db.run('DELETE FROM suppliers WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Supplier not found' });
  res.json({ deleted: true });
});

async function hydratePo(po) {
  if (!po) return null;
  const items = await db.all(
    `SELECT poi.*, i.sku, i.unit
     FROM purchase_order_items poi
     LEFT JOIN inventory i ON i.id = poi.inventory_id
     WHERE poi.po_id = ?`,
    [po.id]
  );
  return { ...po, items };
}

router.get('/purchase-orders', async (req, res) => {
  const [rows, allItems] = await Promise.all([
    db.all(
      `SELECT po.*, s.name as supplier_name, s.phone as supplier_phone
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       WHERE po.workspace_id = ?
       ORDER BY po.id DESC`,
      [req.workspaceId]
    ),
    db.all(
      `SELECT poi.*, i.sku, i.unit
       FROM purchase_order_items poi
       JOIN purchase_orders po ON po.id = poi.po_id
       LEFT JOIN inventory i ON i.id = poi.inventory_id
       WHERE po.workspace_id = ?`,
      [req.workspaceId]
    ),
  ]);
  const itemsByPo = new Map();
  for (const it of allItems) {
    const k = Number(it.po_id);
    if (!itemsByPo.has(k)) itemsByPo.set(k, []);
    itemsByPo.get(k).push(it);
  }
  res.json(rows.map((r) => ({ ...r, items: itemsByPo.get(Number(r.id)) || [] })));
});

router.post('/purchase-orders', async (req, res) => {
  const { supplier_id, order_date, expected_date = '', notes = '', items = [] } = req.body || {};
  if (!supplier_id || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Supplier and at least one order item are required' });
  }

  let subtotal = 0;
  let taxTotal = 0;
  const preparedItems = [];

  for (const raw of items) {
    const inv = await db.get('SELECT * FROM inventory WHERE id = ? AND workspace_id = ?', [raw.inventory_id, req.workspaceId]);
    if (!inv) return res.status(400).json({ error: `Inventory item ${raw.inventory_id} not found` });
    const qty = Math.max(1, Number(raw.quantity) || 1);
    const unitCost = raw.unit_cost !== undefined ? Number(raw.unit_cost) : Number(inv.cost_price);
    const gstRate = raw.gst_rate !== undefined ? Number(raw.gst_rate) : Number(inv.gst_rate);
    const base = qty * unitCost;
    const tax = (base * gstRate) / 100;
    subtotal += base;
    taxTotal += tax;
    preparedItems.push({
      inventory_id: inv.id,
      item_name: inv.name,
      quantity: qty,
      unit_cost: unitCost,
      gst_rate: gstRate,
      line_total: Number((base + tax).toFixed(2)),
    });
  }

  const grandTotal = Number((subtotal + taxTotal).toFixed(2));
  const poNumber = await nextCode('purchase_orders', `PO-${new Date().getFullYear()}`, req.workspaceId);
  const actualOrderDate = order_date || new Date().toISOString().slice(0, 10);

  const poId = await db.insert(
    `INSERT INTO purchase_orders (workspace_id, po_number, supplier_id, order_date, expected_date, status, subtotal, tax_total, grand_total, notes)
     VALUES (?, ?, ?, ?, ?, 'ordered', ?, ?, ?, ?)`,
    [req.workspaceId, poNumber, supplier_id, actualOrderDate, expected_date, Number(subtotal.toFixed(2)), Number(taxTotal.toFixed(2)), grandTotal, notes.trim()]
  );

  for (const line of preparedItems) {
    await db.insert(
      `INSERT INTO purchase_order_items (po_id, inventory_id, item_name, quantity, unit_cost, gst_rate, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [poId, line.inventory_id, line.item_name, line.quantity, line.unit_cost, line.gst_rate, line.line_total]
    );
  }

  const created = await db.get(
    'SELECT po.*, s.name as supplier_name, s.phone as supplier_phone FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ?',
    [poId]
  );
  res.status(201).json(await hydratePo(created));
});

router.post('/purchase-orders/:id/receive', async (req, res) => {
  const po = await db.get('SELECT * FROM purchase_orders WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!po) return res.status(404).json({ error: 'Purchase order not found' });
  if (po.status !== 'ordered') {
    return res.status(400).json({ error: `Cannot receive PO with status "${po.status}"` });
  }

  const items = await db.all('SELECT * FROM purchase_order_items WHERE po_id = ?', [po.id]);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const item of items) {
    await db.run('UPDATE inventory SET quantity = quantity + ?, cost_price = ?, updated_at = ? WHERE id = ? AND workspace_id = ?', [
      item.quantity,
      item.unit_cost,
      now,
      item.inventory_id,
      req.workspaceId,
    ]);
    await db.insert(
      `INSERT INTO stock_movements (workspace_id, inventory_id, change_qty, reason, reference_type, reference_id, user_id)
       VALUES (?, ?, ?, ?, 'purchase_order', ?, ?)`,
      [req.workspaceId, item.inventory_id, item.quantity, `Received via ${po.po_number}`, po.id, req.user.id]
    );
  }

  await db.run("UPDATE purchase_orders SET status = 'received' WHERE id = ?", [po.id]);
  const updated = await db.get(
    'SELECT po.*, s.name as supplier_name, s.phone as supplier_phone FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ?',
    [po.id]
  );
  res.json(await hydratePo(updated));
});

router.post('/purchase-orders/:id/cancel', async (req, res) => {
  const po = await db.get('SELECT * FROM purchase_orders WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!po) return res.status(404).json({ error: 'Purchase order not found' });
  if (po.status !== 'ordered') return res.status(400).json({ error: 'Only open purchase orders can be cancelled' });
  await db.run("UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?", [po.id]);
  const updated = await db.get(
    'SELECT po.*, s.name as supplier_name, s.phone as supplier_phone FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id WHERE po.id = ?',
    [po.id]
  );
  res.json(await hydratePo(updated));
});

export default router;
