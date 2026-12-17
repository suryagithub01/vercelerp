import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, parseWorkspace, isPostgres } from '../db.js';
import { requireAuth, requireRole, requireWorkspace } from '../auth.js';
import { broadcastWorkspaceUpdate, broadcastPlatformUpdate } from '../events.js';
import { decryptRow } from '../crypto.js';
import { buildStructuredCsv } from '../csv.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const isServerless = Boolean(process.env.VERCEL || isPostgres);

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const router = Router();
router.use(requireAuth, requireWorkspace);

router.get('/', (req, res) => {
  res.json(req.workspace);
});

router.put('/', requireRole('owner', 'super_admin'), async (req, res) => {
  const {
    name,
    subtitle,
    address,
    phone,
    owner_email,
    gstin,
    currency_symbol,
    default_consultation_fee,
    logo_url,
    brand_color,
    reg_number,
    print_footer,
    upi_id,
    upi_name,
    rx_config,
    custom_categories,
    custom_units,
  } = req.body || {};

  const categoriesJson =
    Array.isArray(custom_categories) && custom_categories.length > 0
      ? JSON.stringify([...new Set(custom_categories.map((c) => String(c).trim()).filter(Boolean))])
      : req.workspace.custom_categories_json;

  const unitsJson =
    Array.isArray(custom_units) && custom_units.length > 0
      ? JSON.stringify([...new Set(custom_units.map((u) => String(u).trim()).filter(Boolean))])
      : req.workspace.custom_units_json;

  const rxConfigJson =
    rx_config && typeof rx_config === 'object'
      ? JSON.stringify({ ...(req.workspace.rx_config || {}), ...rx_config })
      : req.workspace.rx_config_json || '';

  await db.run(
    `UPDATE workspaces
     SET name = ?, subtitle = ?, address = ?, phone = ?, owner_email = ?, gstin = ?, currency_symbol = ?,
         default_consultation_fee = ?, logo_url = ?, brand_color = ?, reg_number = ?, print_footer = ?,
         upi_id = ?, upi_name = ?, rx_config_json = ?, custom_categories_json = ?, custom_units_json = ?
     WHERE id = ?`,
    [
      name ?? req.workspace.name,
      subtitle ?? req.workspace.subtitle,
      address ?? req.workspace.address,
      phone ?? req.workspace.phone,
      owner_email ?? req.workspace.owner_email,
      gstin !== undefined ? gstin.trim().toUpperCase() : req.workspace.gstin,
      currency_symbol ?? req.workspace.currency_symbol,
      default_consultation_fee !== undefined ? Number(default_consultation_fee) : req.workspace.default_consultation_fee,
      logo_url !== undefined ? String(logo_url).trim() : (req.workspace.logo_url || ''),
      brand_color !== undefined ? String(brand_color).trim() : (req.workspace.brand_color || ''),
      reg_number !== undefined ? String(reg_number).trim() : (req.workspace.reg_number || ''),
      print_footer !== undefined ? String(print_footer).trim() : (req.workspace.print_footer || ''),
      upi_id !== undefined ? String(upi_id).trim() : (req.workspace.upi_id || ''),
      upi_name !== undefined ? String(upi_name).trim() : (req.workspace.upi_name || ''),
      rxConfigJson,
      categoriesJson,
      unitsJson,
      req.workspaceId,
    ]
  );

  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [req.workspaceId]));
  broadcastWorkspaceUpdate(req.workspaceId, updated);
  broadcastPlatformUpdate();
  res.json(updated);
});

// Upload & save logo: stores permanently in Postgres on Vercel/cloud, or local disk on self-hosted Node
router.post('/logo', requireRole('owner', 'super_admin'), async (req, res) => {
  const { dataUrl } = req.body || {};
  if (!dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'Image data is required' });
  }
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Invalid image format. Please upload PNG, JPG, WEBP, GIF, or SVG.' });
  }
  const [, mime, base64Data] = match;
  const ext = MIME_TO_EXT[mime.toLowerCase()];
  if (!ext) {
    return res.status(400).json({ error: 'Unsupported image type. Use PNG, JPG, WEBP, GIF, or SVG.' });
  }
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Logo image must be under 2 MB.' });
  }

  let storedUrl = dataUrl;
  if (!isServerless) {
    const logosDir = path.join(UPLOADS_DIR, 'logos');
    if (!fs.existsSync(logosDir)) {
      fs.mkdirSync(logosDir, { recursive: true });
    }
    const filename = `ws-${req.workspaceId}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(logosDir, filename), buffer);
    storedUrl = `/uploads/logos/${filename}`;
  }

  await db.run('UPDATE workspaces SET logo_url = ? WHERE id = ?', [storedUrl, req.workspaceId]);

  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [req.workspaceId]));
  broadcastWorkspaceUpdate(req.workspaceId, updated);
  broadcastPlatformUpdate();
  res.json(updated);
});

router.delete('/logo', requireRole('owner', 'super_admin'), async (req, res) => {
  await db.run("UPDATE workspaces SET logo_url = '' WHERE id = ?", [req.workspaceId]);
  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [req.workspaceId]));
  broadcastWorkspaceUpdate(req.workspaceId, updated);
  broadcastPlatformUpdate();
  res.json(updated);
});

router.put('/categories', async (req, res) => {
  const { custom_categories } = req.body || {};
  if (!Array.isArray(custom_categories) || custom_categories.length === 0) {
    return res.status(400).json({ error: 'At least one category is required' });
  }
  const cleaned = [...new Set(custom_categories.map((c) => String(c).trim()).filter(Boolean))];
  if (cleaned.length === 0) {
    return res.status(400).json({ error: 'Category names cannot be empty' });
  }
  await db.run('UPDATE workspaces SET custom_categories_json = ? WHERE id = ?', [JSON.stringify(cleaned), req.workspaceId]);
  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [req.workspaceId]));
  broadcastWorkspaceUpdate(req.workspaceId, updated);
  res.json(updated);
});

router.get('/backup', requireRole('owner', 'super_admin'), async (req, res) => {
  const wid = req.workspaceId;
  const [
    users,
    patients,
    appointments,
    prescriptions,
    prescription_items,
    suppliers,
    inventory,
    stock_movements,
    purchase_orders,
    purchase_order_items,
    invoices,
    invoice_items,
    invoice_payments,
  ] = await Promise.all([
    db.all('SELECT id, name, email, role, staff_role, specialization, phone, active, created_at FROM users WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM patients WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM appointments WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM prescriptions WHERE workspace_id = ?', [wid]),
    db.all('SELECT pi.* FROM prescription_items pi JOIN prescriptions pr ON pr.id = pi.prescription_id WHERE pr.workspace_id = ?', [wid]),
    db.all('SELECT * FROM suppliers WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM inventory WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM stock_movements WHERE workspace_id = ?', [wid]),
    db.all('SELECT * FROM purchase_orders WHERE workspace_id = ?', [wid]),
    db.all('SELECT poi.* FROM purchase_order_items poi JOIN purchase_orders po ON po.id = poi.po_id WHERE po.workspace_id = ?', [wid]),
    db.all('SELECT * FROM invoices WHERE workspace_id = ?', [wid]),
    db.all('SELECT ii.* FROM invoice_items ii JOIN invoices inv ON inv.id = ii.invoice_id WHERE inv.workspace_id = ?', [wid]),
    db.all('SELECT * FROM invoice_payments WHERE workspace_id = ?', [wid]),
  ]);

  const decryptedPatients = patients.map((p) => decryptRow(p, ['phone', 'email', 'address', 'allergies', 'medical_history'], wid));
  const decryptedPrescriptions = prescriptions.map((pr) => decryptRow(pr, ['diagnosis', 'vitals', 'notes'], wid));

  res.json({
    exported_at: new Date().toISOString(),
    workspace: req.workspace,
    counts: {
      users: users.length,
      patients: decryptedPatients.length,
      appointments: appointments.length,
      prescriptions: decryptedPrescriptions.length,
      suppliers: suppliers.length,
      inventory: inventory.length,
      purchase_orders: purchase_orders.length,
      invoices: invoices.length,
      invoice_payments: invoice_payments.length,
    },
    data: {
      users,
      patients: decryptedPatients,
      appointments,
      prescriptions: decryptedPrescriptions,
      prescription_items,
      suppliers,
      inventory,
      stock_movements,
      purchase_orders,
      purchase_order_items,
      invoices,
      invoice_items,
      invoice_payments,
    },
  });
});

router.get('/export-csv', requireRole('owner', 'super_admin'), async (req, res) => {
  const wid = req.workspaceId;
  const type = String(req.query.type || 'all').toLowerCase();

  const [rawPatients, appointments, inventory, suppliers, invoices, users] = await Promise.all([
    type === 'all' || type === 'patients' ? db.all('SELECT * FROM patients WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
    type === 'all' || type === 'appointments' ? db.all('SELECT * FROM appointments WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
    type === 'all' || type === 'inventory' ? db.all('SELECT * FROM inventory WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
    type === 'all' || type === 'suppliers' ? db.all('SELECT * FROM suppliers WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
    type === 'all' || type === 'invoices' ? db.all('SELECT * FROM invoices WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
    type === 'all' ? db.all('SELECT id, name, email, role, staff_role, specialization, phone, active, created_at FROM users WHERE workspace_id = ? ORDER BY id ASC', [wid]) : [],
  ]);

  const patients = rawPatients.map((p) => decryptRow(p, ['phone', 'email', 'address', 'allergies', 'medical_history'], wid));

  const sections = [];
  if (type === 'all' || type === 'patients') {
    sections.push({
      title: 'PATIENTS',
      columns: [
        { key: 'patient_code', label: 'Patient Code' },
        { key: 'name', label: 'Name' },
        { key: 'gender', label: 'Gender' },
        { key: 'dob', label: 'DOB' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'blood_group', label: 'Blood Group' },
        { key: 'address', label: 'Address' },
        { key: 'allergies', label: 'Allergies' },
        { key: 'medical_history', label: 'Medical History' },
        { key: 'created_at', label: 'Created At' },
      ],
      rows: patients,
    });
  }
  if (type === 'all' || type === 'appointments') {
    sections.push({
      title: 'APPOINTMENTS',
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'patient_id', label: 'Patient ID' },
        { key: 'doctor_id', label: 'Doctor ID' },
        { key: 'appointment_date', label: 'Date' },
        { key: 'appointment_time', label: 'Time' },
        { key: 'reason', label: 'Reason' },
        { key: 'status', label: 'Status' },
        { key: 'notes', label: 'Notes' },
      ],
      rows: appointments,
    });
  }
  if (type === 'all' || type === 'inventory') {
    sections.push({
      title: 'INVENTORY',
      columns: [
        { key: 'sku', label: 'SKU' },
        { key: 'name', label: 'Item Name' },
        { key: 'category', label: 'Category' },
        { key: 'unit', label: 'Unit' },
        { key: 'batch_number', label: 'Batch' },
        { key: 'expiry_date', label: 'Expiry Date' },
        { key: 'cost_price', label: 'Cost Price' },
        { key: 'selling_price', label: 'Selling Price' },
        { key: 'gst_rate', label: 'GST %' },
        { key: 'quantity', label: 'Quantity' },
        { key: 'reorder_level', label: 'Reorder Level' },
      ],
      rows: inventory,
    });
  }
  if (type === 'all' || type === 'suppliers') {
    sections.push({
      title: 'SUPPLIERS',
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Supplier Name' },
        { key: 'contact_person', label: 'Contact Person' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'gstin', label: 'GSTIN' },
        { key: 'address', label: 'Address' },
      ],
      rows: suppliers,
    });
  }
  if (type === 'all' || type === 'invoices') {
    sections.push({
      title: 'INVOICES',
      columns: [
        { key: 'invoice_number', label: 'Invoice #' },
        { key: 'customer_name', label: 'Customer / Patient' },
        { key: 'customer_phone', label: 'Phone' },
        { key: 'subtotal', label: 'Subtotal' },
        { key: 'tax_total', label: 'Tax Total' },
        { key: 'discount', label: 'Discount' },
        { key: 'grand_total', label: 'Grand Total' },
        { key: 'paid_amount', label: 'Paid Amount' },
        { key: 'payment_status', label: 'Payment Status' },
        { key: 'payment_method', label: 'Payment Method' },
        { key: 'created_at', label: 'Created At' },
      ],
      rows: invoices,
    });
  }
  if (type === 'all') {
    sections.push({
      title: 'TEAM USERS',
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role' },
        { key: 'staff_role', label: 'Staff Role' },
        { key: 'phone', label: 'Phone' },
        { key: 'active', label: 'Active' },
      ],
      rows: users,
    });
  }

  const csv = buildStructuredCsv(sections);
  const filename = `${req.workspace?.code || 'workspace'}-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

export default router;
