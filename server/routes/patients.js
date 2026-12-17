import { Router } from 'express';
import { db, nextCode } from '../db.js';
import { requireAuth, requireWorkspace, requireCategory } from '../auth.js';
import { encryptField, decryptRow } from '../crypto.js';

const ENC_FIELDS = ['phone', 'email', 'address', 'allergies', 'medical_history'];

const router = Router();
router.use(requireAuth, requireWorkspace, requireCategory('healthcare'));

router.get('/', async (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const rows = await db.all('SELECT * FROM patients WHERE workspace_id = ? ORDER BY id DESC', [req.workspaceId]);
  const decrypted = rows.map((r) => decryptRow(r, ENC_FIELDS, req.workspaceId));
  if (!q) return res.json(decrypted);
  res.json(
    decrypted.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.patient_code || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q)
    )
  );
});

router.get('/:id', async (req, res) => {
  const rawPatient = await db.get('SELECT * FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!rawPatient) return res.status(404).json({ error: 'Patient not found' });
  const patient = decryptRow(rawPatient, ENC_FIELDS, req.workspaceId);

  const [appointments, rawPrescriptions, invoices] = await Promise.all([
    db.all(
      `SELECT a.*, u.name as doctor_name
       FROM appointments a JOIN users u ON u.id = a.doctor_id
       WHERE a.patient_id = ? AND a.workspace_id = ?
       ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
      [req.params.id, req.workspaceId]
    ),
    db.all(
      `SELECT pr.*, u.name as doctor_name
       FROM prescriptions pr JOIN users u ON u.id = pr.doctor_id
       WHERE pr.patient_id = ? AND pr.workspace_id = ?
       ORDER BY pr.created_at DESC`,
      [req.params.id, req.workspaceId]
    ),
    db.all(
      'SELECT * FROM invoices WHERE patient_id = ? AND workspace_id = ? ORDER BY created_at DESC',
      [req.params.id, req.workspaceId]
    ),
  ]);

  const prescriptions = rawPrescriptions.map((r) => decryptRow(r, ['diagnosis', 'vitals', 'notes'], req.workspaceId));
  res.json({ ...patient, appointments, prescriptions, invoices });
});

router.post('/', async (req, res) => {
  const { name, dob = '', gender = 'Other', phone, email = '', blood_group = '', address = '', allergies = '', medical_history = '' } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'Patient name and phone are required' });
  }
  const code = await nextCode('patients', 'PAT', req.workspaceId);
  const wid = req.workspaceId;
  const id = await db.insert(
    `INSERT INTO patients (workspace_id, patient_code, name, dob, gender, phone, email, blood_group, address, allergies, medical_history)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      wid,
      code,
      name.trim(),
      dob,
      gender,
      encryptField(phone.trim(), wid),
      encryptField(email.trim(), wid),
      blood_group,
      encryptField(address.trim(), wid),
      encryptField(allergies.trim(), wid),
      encryptField(medical_history.trim(), wid),
    ]
  );
  const created = await db.get('SELECT * FROM patients WHERE id = ?', [id]);
  res.status(201).json(decryptRow(created, ENC_FIELDS, wid));
});

router.put('/:id', async (req, res) => {
  const wid = req.workspaceId;
  const existing = await db.get('SELECT * FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, wid]);
  if (!existing) return res.status(404).json({ error: 'Patient not found' });
  const { name, dob, gender, phone, email, blood_group, address, allergies, medical_history } = req.body || {};
  await db.run(
    `UPDATE patients
     SET name = ?, dob = ?, gender = ?, phone = ?, email = ?, blood_group = ?, address = ?, allergies = ?, medical_history = ?
     WHERE id = ? AND workspace_id = ?`,
    [
      name ?? existing.name,
      dob ?? existing.dob,
      gender ?? existing.gender,
      phone !== undefined ? encryptField(phone.trim(), wid) : existing.phone,
      email !== undefined ? encryptField(email.trim(), wid) : existing.email,
      blood_group ?? existing.blood_group,
      address !== undefined ? encryptField(address.trim(), wid) : existing.address,
      allergies !== undefined ? encryptField(allergies.trim(), wid) : existing.allergies,
      medical_history !== undefined ? encryptField(medical_history.trim(), wid) : existing.medical_history,
      req.params.id,
      wid,
    ]
  );
  const updated = await db.get('SELECT * FROM patients WHERE id = ?', [req.params.id]);
  res.json(decryptRow(updated, ENC_FIELDS, wid));
});

router.delete('/:id', async (req, res) => {
  if (req.workspace?.features?.delete_patients === false) {
    return res.status(403).json({ error: 'Deleting patient records is disabled in your current plan access settings.' });
  }
  const info = await db.run('DELETE FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Patient not found' });
  res.json({ deleted: true });
});

export default router;
