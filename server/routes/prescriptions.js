import { Router } from 'express';
import { db, nextCode } from '../db.js';
import { requireAuth, requireWorkspace, requireCategory } from '../auth.js';
import { encryptField, decryptRow } from '../crypto.js';

const RX_DEC_FIELDS = ['diagnosis', 'vitals', 'notes', 'patient_phone', 'patient_allergies'];

const router = Router();
router.use(requireAuth, requireWorkspace, requireCategory('healthcare'));

async function hydratePrescription(rx, workspaceId) {
  if (!rx) return null;
  const items = await db.all(
    `SELECT pi.*, i.sku, i.selling_price, i.gst_rate, i.quantity as stock_available, i.unit
     FROM prescription_items pi
     LEFT JOIN inventory i ON i.id = pi.inventory_id
     WHERE pi.prescription_id = ?`,
    [rx.id]
  );
  return { ...decryptRow(rx, RX_DEC_FIELDS, workspaceId), items };
}

router.get('/', async (req, res) => {
  const [rows, allItems] = await Promise.all([
    db.all(
      `SELECT pr.*, p.name as patient_name, p.patient_code, p.dob as patient_dob, p.gender as patient_gender,
              p.phone as patient_phone, p.allergies as patient_allergies,
              u.name as doctor_name, u.specialization as doctor_specialization
       FROM prescriptions pr
       JOIN patients p ON p.id = pr.patient_id
       JOIN users u ON u.id = pr.doctor_id
       WHERE pr.workspace_id = ?
       ORDER BY pr.id DESC`,
      [req.workspaceId]
    ),
    db.all(
      `SELECT pi.*, i.sku, i.selling_price, i.gst_rate, i.quantity as stock_available, i.unit
       FROM prescription_items pi
       JOIN prescriptions pr ON pr.id = pi.prescription_id
       LEFT JOIN inventory i ON i.id = pi.inventory_id
       WHERE pr.workspace_id = ?`,
      [req.workspaceId]
    ),
  ]);
  const itemsByRx = new Map();
  for (const it of allItems) {
    const k = Number(it.prescription_id);
    if (!itemsByRx.has(k)) itemsByRx.set(k, []);
    itemsByRx.get(k).push(it);
  }
  res.json(
    rows.map((r) => ({
      ...decryptRow(r, RX_DEC_FIELDS, req.workspaceId),
      items: itemsByRx.get(Number(r.id)) || [],
    }))
  );
});

router.post('/', async (req, res) => {
  const { patient_id, doctor_id, appointment_id = null, diagnosis, vitals = '', notes = '', items = [] } = req.body || {};
  if (!patient_id || !diagnosis || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Patient, diagnosis, and at least one medicine item are required' });
  }
  const actualDoctorId = doctor_id || req.user.id;
  const rxNumber = await nextCode('prescriptions', `RX-${new Date().getFullYear()}`, req.workspaceId);

  const rxId = await db.insert(
    `INSERT INTO prescriptions (workspace_id, rx_number, patient_id, doctor_id, appointment_id, diagnosis, vitals, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.workspaceId,
      rxNumber,
      patient_id,
      actualDoctorId,
      appointment_id || null,
      encryptField(diagnosis.trim(), req.workspaceId),
      encryptField(vitals.trim(), req.workspaceId),
      encryptField(notes.trim(), req.workspaceId),
    ]
  );

  for (const item of items) {
    let medName = (item.medicine_name || '').trim();
    if (item.inventory_id && !medName) {
      const inv = await db.get('SELECT name FROM inventory WHERE id = ? AND workspace_id = ?', [item.inventory_id, req.workspaceId]);
      if (inv) medName = inv.name;
    }
    if (!medName) continue;
    await db.insert(
      `INSERT INTO prescription_items (prescription_id, inventory_id, medicine_name, dosage, frequency, duration, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [rxId, item.inventory_id || null, medName, item.dosage || '', item.frequency || '', item.duration || '', Math.max(1, Number(item.quantity) || 1)]
    );
  }

  if (appointment_id) {
    await db.run("UPDATE appointments SET status = 'completed' WHERE id = ? AND workspace_id = ?", [appointment_id, req.workspaceId]);
  }

  const created = await db.get(
    `SELECT pr.*, p.name as patient_name, p.patient_code, p.dob as patient_dob, p.gender as patient_gender,
            p.phone as patient_phone, p.allergies as patient_allergies,
            u.name as doctor_name, u.specialization as doctor_specialization
     FROM prescriptions pr
     JOIN patients p ON p.id = pr.patient_id
     JOIN users u ON u.id = pr.doctor_id
     WHERE pr.id = ?`,
    [rxId]
  );
  res.status(201).json(await hydratePrescription(created, req.workspaceId));
});

router.post('/:id/dispense', async (req, res) => {
  const rx = await db.get('SELECT * FROM prescriptions WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!rx) return res.status(404).json({ error: 'Prescription not found' });
  if (rx.status === 'dispensed') {
    return res.status(400).json({ error: 'Prescription is already dispensed' });
  }

  const items = await db.all('SELECT * FROM prescription_items WHERE prescription_id = ?', [rx.id]);
  for (const item of items) {
    if (item.inventory_id) {
      const inv = await db.get('SELECT id, name, quantity FROM inventory WHERE id = ? AND workspace_id = ?', [item.inventory_id, req.workspaceId]);
      if (inv && Number(inv.quantity) < Number(item.quantity)) {
        return res.status(400).json({
          error: `Insufficient stock for ${inv.name} (Available: ${inv.quantity}, Needed: ${item.quantity})`,
        });
      }
    }
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const item of items) {
    if (item.inventory_id) {
      await db.run('UPDATE inventory SET quantity = quantity - ?, updated_at = ? WHERE id = ? AND workspace_id = ?', [
        item.quantity,
        now,
        item.inventory_id,
        req.workspaceId,
      ]);
      await db.insert(
        `INSERT INTO stock_movements (workspace_id, inventory_id, change_qty, reason, reference_type, reference_id, user_id)
         VALUES (?, ?, ?, ?, 'prescription', ?, ?)`,
        [req.workspaceId, item.inventory_id, -item.quantity, `Dispensed on ${rx.rx_number}`, rx.id, req.user.id]
      );
    }
  }

  await db.run("UPDATE prescriptions SET status = 'dispensed' WHERE id = ?", [rx.id]);

  const updated = await db.get(
    `SELECT pr.*, p.name as patient_name, p.patient_code, p.dob as patient_dob, p.gender as patient_gender,
            p.phone as patient_phone, p.allergies as patient_allergies,
            u.name as doctor_name, u.specialization as doctor_specialization
     FROM prescriptions pr
     JOIN patients p ON p.id = pr.patient_id
     JOIN users u ON u.id = pr.doctor_id
     WHERE pr.id = ?`,
    [rx.id]
  );
  res.json(await hydratePrescription(updated, req.workspaceId));
});

router.delete('/:id', async (req, res) => {
  const info = await db.run('DELETE FROM prescriptions WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Prescription not found' });
  res.json({ deleted: true });
});

export default router;
