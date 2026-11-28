import { Router } from 'express';
import { db, nextCode } from '../db.js';
import { requireAuth, requireWorkspace, requireCategory } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace, requireCategory('healthcare'));

router.get('/', async (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  let rows;
  if (q) {
    const like = `%${q}%`;
    rows = await db.all(
      `SELECT * FROM patients
       WHERE workspace_id = ? AND (lower(name) LIKE ? OR lower(patient_code) LIKE ? OR lower(phone) LIKE ? OR lower(email) LIKE ?)
       ORDER BY id DESC`,
      [req.workspaceId, like, like, like, like]
    );
  } else {
    rows = await db.all('SELECT * FROM patients WHERE workspace_id = ? ORDER BY id DESC', [req.workspaceId]);
  }
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const patient = await db.get('SELECT * FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const appointments = await db.all(
    `SELECT a.*, u.name as doctor_name
     FROM appointments a JOIN users u ON u.id = a.doctor_id
     WHERE a.patient_id = ? AND a.workspace_id = ?
     ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
    [req.params.id, req.workspaceId]
  );

  const prescriptions = await db.all(
    `SELECT pr.*, u.name as doctor_name
     FROM prescriptions pr JOIN users u ON u.id = pr.doctor_id
     WHERE pr.patient_id = ? AND pr.workspace_id = ?
     ORDER BY pr.created_at DESC`,
    [req.params.id, req.workspaceId]
  );

  const invoices = await db.all(
    'SELECT * FROM invoices WHERE patient_id = ? AND workspace_id = ? ORDER BY created_at DESC',
    [req.params.id, req.workspaceId]
  );

  res.json({ ...patient, appointments, prescriptions, invoices });
});

router.post('/', async (req, res) => {
  const { name, dob = '', gender = 'Other', phone, email = '', blood_group = '', address = '', allergies = '', medical_history = '' } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'Patient name and phone are required' });
  }
  const code = await nextCode('patients', 'PAT', req.workspaceId);
  const id = await db.insert(
    `INSERT INTO patients (workspace_id, patient_code, name, dob, gender, phone, email, blood_group, address, allergies, medical_history)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.workspaceId, code, name.trim(), dob, gender, phone.trim(), email.trim(), blood_group, address.trim(), allergies.trim(), medical_history.trim()]
  );
  res.status(201).json(await db.get('SELECT * FROM patients WHERE id = ?', [id]));
});

router.put('/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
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
      phone ?? existing.phone,
      email ?? existing.email,
      blood_group ?? existing.blood_group,
      address ?? existing.address,
      allergies ?? existing.allergies,
      medical_history ?? existing.medical_history,
      req.params.id,
      req.workspaceId,
    ]
  );
  res.json(await db.get('SELECT * FROM patients WHERE id = ?', [req.params.id]));
});

router.delete('/:id', async (req, res) => {
  const info = await db.run('DELETE FROM patients WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'Patient not found' });
  res.json({ deleted: true });
});

export default router;
