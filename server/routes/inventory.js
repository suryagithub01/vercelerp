import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireWorkspace } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace);

router.get('/', async (req, res) => {
  const { q = '', category = '', alert = '' } = req.query;
  const clauses = ['i.workspace_id = ?'];
  const params = [req.workspaceId];

  if (q.trim()) {
    const like = `%${q.trim().toLowerCase()}%`;
    clauses.push('(lower(i.name) LIKE ? OR lower(i.sku) LIKE ? OR lower(i.batch_number) LIKE ? OR lower(COALESCE(i.barcode, \'\')) LIKE ?)');
    params.push(like, like, like, like);
  }
  if (category && category !== 'All') {
    clauses.push('i.category = ?');
    params.push(category);
  }
  if (alert === 'low') {
    clauses.push('i.quantity <= i.reorder_level');
  } else if (alert === 'expiring') {
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    clauses.push("i.expiry_date != '' AND i.expiry_date <= ?");
    params.push(in30Days);
  }

  const items = await db.all(
    `SELECT i.*, s.name as supplier_name
     FROM inventory i
     LEFT JOIN suppliers s ON s.id = i.supplier_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY i.id DESC`,
    params
  );
  res.json(items);
});

router.get('/movements', async (req, res) => {
  const rows = await db.all(
    `SELECT sm.*, i.name as item_name, i.sku, u.name as user_name
     FROM stock_movements sm
     JOIN inventory i ON i.id = sm.inventory_id
     LEFT JOIN users u ON u.id = sm.user_id
     WHERE sm.workspace_id = ?
     ORDER BY sm.id DESC
     LIMIT 60`,
    [req.workspaceId]
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const {
    sku,
    barcode = '',
    name,
    category = req.workspace.category === 'healthcare' ? 'Medicine' : 'Retail Goods',
    unit = 'Unit',
    batch_number = '',
    expiry_date = '',
    cost_price = 0,
    selling_price = 0,
    gst_rate = 12,
    quantity = 0,
    reorder_level = 10,
    supplier_id = null,
  } = req.body || {};

  if (!sku || !name) {
    return res.status(400).json({ error: 'SKU and item name are required' });
  }
  try {
    const id = await db.insert(
      `INSERT INTO inventory (workspace_id, sku, barcode, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.workspaceId,
        sku.trim().toUpperCase(),
        barcode.trim(),
        name.trim(),
        category,
        unit,
        batch_number.trim(),
        expiry_date,
        Number(cost_price) || 0,
        Number(selling_price) || 0,
        Number(gst_rate) || 0,
        Number(quantity) || 0,
        Number(reorder_level) || 0,
        supplier_id || null,
      ]
    );

    if (Number(quantity) > 0) {
      await db.insert(
        `INSERT INTO stock_movements (workspace_id, inventory_id, change_qty, reason, reference_type, user_id)
         VALUES (?, ?, ?, 'Opening Stock', 'manual', ?)`,
        [req.workspaceId, id, Number(quantity), req.user.id]
      );
    }

    const created = await db.get(
      'SELECT i.*, s.name as supplier_name FROM inventory i LEFT JOIN suppliers s ON s.id = i.supplier_id WHERE i.id = ?',
      [id]
    );
    res.status(201).json(created);
  } catch (err) {
    if (String(err.message).toLowerCase().includes('unique') || String(err.code) === '23505') {
      return res.status(409).json({ error: 'An inventory item with this SKU already exists in this workspace' });
    }
    res.status(500).json({ error: 'Failed to create inventory item' });
  }
});

router.put('/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM inventory WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!existing) return res.status(404).json({ error: 'Inventory item not found' });

  const { sku, barcode, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, reorder_level, supplier_id } = req.body || {};
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await db.run(
    `UPDATE inventory
     SET sku = ?, barcode = ?, name = ?, category = ?, unit = ?, batch_number = ?, expiry_date = ?,
         cost_price = ?, selling_price = ?, gst_rate = ?, reorder_level = ?, supplier_id = ?, updated_at = ?
     WHERE id = ? AND workspace_id = ?`,
    [
      sku ? sku.trim().toUpperCase() : existing.sku,
      barcode !== undefined ? barcode.trim() : (existing.barcode || ''),
      name ?? existing.name,
      category ?? existing.category,
      unit ?? existing.unit,
      batch_number ?? existing.batch_number,
      expiry_date ?? existing.expiry_date,
      cost_price !== undefined ? Number(cost_price) : existing.cost_price,
      selling_price !== undefined ? Number(selling_price) : existing.selling_price,
      gst_rate !== undefined ? Number(gst_rate) : existing.gst_rate,
      reorder_level !== undefined ? Number(reorder_level) : existing.reorder_level,
      supplier_id !== undefined ? (supplier_id || null) : existing.supplier_id,
      now,
      req.params.id,
      req.workspaceId,
    ]
  );
  const updated = await db.get(
    'SELECT i.*, s.name as supplier_name FROM inventory i LEFT JOIN suppliers s ON s.id = i.supplier_id WHERE i.id = ?',
    [req.params.id]
  );
  res.json(updated);
});

router.post('/:id/adjust', async (req, res) => {
  const existing = await db.get('SELECT * FROM inventory WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!existing) return res.status(404).json({ error: 'Inventory item not found' });

  const { change_qty, reason = 'Manual stock adjustment' } = req.body || {};
  const delta = Number(change_qty);
  if (!delta || Number.isNaN(delta)) {
    return res.status(400).json({ error: 'Non-zero adjustment quantity is required' });
  }
  if (Number(existing.quantity) + delta < 0) {
    return res.status(400).json({ error: 'Stock cannot go below zero' });
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  await db.run('UPDATE inventory SET quantity = quantity + ?, updated_at = ? WHERE id = ? AND workspace_id = ?', [
    delta,
    now,
    req.params.id,
    req.workspaceId,
  ]);
  await db.insert(
    `INSERT INTO stock_movements (workspace_id, inventory_id, change_qty, reason, reference_type, user_id)
     VALUES (?, ?, ?, ?, 'adjustment', ?)`,
    [req.workspaceId, req.params.id, delta, reason.trim() || 'Manual adjustment', req.user.id]
  );

  const updated = await db.get(
    'SELECT i.*, s.name as supplier_name FROM inventory i LEFT JOIN suppliers s ON s.id = i.supplier_id WHERE i.id = ?',
    [req.params.id]
  );
  res.json(updated);
});

router.delete('/:id', async (req, res) => {
  const info = await db.run('DELETE FROM inventory WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Item not found' });
  res.json({ deleted: true });
});

export default router;
