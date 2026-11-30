import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireWorkspace, requireCategory } from '../auth.js';
import { decryptRow } from '../crypto.js';

const router = Router();
router.use(requireAuth, requireWorkspace, requireCategory('healthcare'));

router.get('/', async (req, res) => {
  const { date, status, doctor_id } = req.query;
  const clauses = ['a.workspace_id = ?'];
  const params = [req.workspaceId];
  if (date) {
    clauses.push('a.appointment_date = ?');
    params.push(date);
  }
  if (status) {
    clauses.push('a.status = ?');
    params.push(status);
  }
  if (doctor_id) {
    clauses.push('a.doctor_id = ?');
    params.push(doctor_id);
  }
  const rows = await db.all(
    `SELECT a.*, p.name as patient_name, p.patient_code, p.phone as patient_phone, u.name as doctor_name, u.specialization
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN users u ON u.id = a.doctor_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY a.appointment_date DESC, a.appointment_time ASC`,
    params
  );
  res.json(rows.map((r) => decryptRow(r, ['patient_phone'], req.workspaceId)));
});

router.post('/', async (req, res) => {
  const { patient_id, doctor_id, appointment_date, appointment_time, reason = '', notes = '' } = req.body || {};
  if (!patient_id || !doctor_id || !appointment_date || !appointment_time) {
    return res.status(400).json({ error: 'Patient, doctor, date, and time are required' });
  }
  const id = await db.insert(
    `INSERT INTO appointments (workspace_id, patient_id, doctor_id, appointment_date, appointment_time, reason, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.workspaceId, patient_id, doctor_id, appointment_date, appointment_time, reason.trim(), notes.trim()]
  );

  const created = await db.get(
    `SELECT a.*, p.name as patient_name, p.patient_code, p.phone as patient_phone, u.name as doctor_name, u.specialization
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN users u ON u.id = a.doctor_id
     WHERE a.id = ?`,
    [id]
  );
  res.status(201).json(decryptRow(created, ['patient_phone'], req.workspaceId));
});

router.patch('/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM appointments WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!existing) return res.status(404).json({ error: 'Appointment not found' });

  const { appointment_date, appointment_time, reason, status, notes, doctor_id } = req.body || {};
  await db.run(
    `UPDATE appointments
     SET appointment_date = ?, appointment_time = ?, reason = ?, status = ?, notes = ?, doctor_id = ?
     WHERE id = ? AND workspace_id = ?`,
    [
      appointment_date ?? existing.appointment_date,
      appointment_time ?? existing.appointment_time,
      reason ?? existing.reason,
      status ?? existing.status,
      notes ?? existing.notes,
      doctor_id ?? existing.doctor_id,
      req.params.id,
      req.workspaceId,
    ]
  );
  const updated = await db.get(
    `SELECT a.*, p.name as patient_name, p.patient_code, p.phone as patient_phone, u.name as doctor_name, u.specialization
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN users u ON u.id = a.doctor_id
     WHERE a.id = ?`,
    [req.params.id]
  );
  res.json(decryptRow(updated, ['patient_phone'], req.workspaceId));
});

router.delete('/:id', async (req, res) => {
  const info = await db.run('DELETE FROM appointments WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Appointment not found' });
  res.json({ deleted: true });
});

export default router;
