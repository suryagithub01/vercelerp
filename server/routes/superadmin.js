import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  db,
  nextCode,
  parseWorkspace,
  PLAN_PRICES,
  defaultFeaturesFor,
  defaultCategoriesFor,
  defaultUnitsFor,
} from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { broadcastWorkspaceUpdate, broadcastPlatformUpdate } from '../events.js';

const router = Router();
router.use(requireAuth, requireRole('super_admin'));

function calcRenewalDate(fromDateStr, billingCycle) {
  const base = fromDateStr && new Date(fromDateStr) > new Date() ? new Date(fromDateStr) : new Date();
  if (billingCycle === 'Yearly') base.setFullYear(base.getFullYear() + 1);
  else if (billingCycle === 'Quarterly') base.setMonth(base.getMonth() + 3);
  else base.setMonth(base.getMonth() + 1);
  return base.toISOString().slice(0, 10);
}

router.get('/overview', async (req, res) => {
  const rawWorkspaces = await db.all(`
    SELECT w.*,
      (SELECT COUNT(*) FROM users u WHERE u.workspace_id = w.id) as user_count,
      (SELECT COUNT(*) FROM invoices i WHERE i.workspace_id = w.id) as invoice_count,
      (SELECT COALESCE(SUM(grand_total), 0) FROM invoices i WHERE i.workspace_id = w.id) as total_revenue,
      (SELECT COUNT(*) FROM patients p WHERE p.workspace_id = w.id) as patient_count,
      (SELECT COUNT(*) FROM inventory inv WHERE inv.workspace_id = w.id) as sku_count
    FROM workspaces w
    ORDER BY w.id DESC
  `);

  const workspaces = rawWorkspaces.map(parseWorkspace);
  const totalRevenue = workspaces.reduce((sum, w) => sum + Number(w.total_revenue || 0), 0);
  const mrr = workspaces
    .filter((w) => w.status === 'active')
    .reduce((sum, w) => sum + Number(w.package_price || 0), 0);
  const healthcareCount = workspaces.filter((w) => w.category === 'healthcare').length;
  const businessCount = workspaces.filter((w) => w.category === 'business').length;
  const activeCount = workspaces.filter((w) => w.status === 'active').length;
  const in15Days = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  const renewalsDueSoon = workspaces.filter((w) => w.renewal_date && w.renewal_date <= in15Days).length;
  const userCountRow = await db.get("SELECT COUNT(*) as c FROM users WHERE role != 'super_admin'");
  const totalUsers = Number(userCountRow?.c || 0);

  const recentInvoices = await db.all(`
    SELECT inv.*, w.name as workspace_name, w.category as workspace_category, w.currency_symbol
    FROM invoices inv
    JOIN workspaces w ON w.id = inv.workspace_id
    ORDER BY inv.id DESC
    LIMIT 25
  `);

  res.json({
    stats: {
      totalWorkspaces: workspaces.length,
      activeWorkspaces: activeCount,
      healthcareWorkspaces: healthcareCount,
      businessWorkspaces: businessCount,
      totalUsers,
      totalPlatformRevenue: Number(totalRevenue.toFixed(2)),
      monthlyRecurringRevenue: Number(mrr.toFixed(2)),
      renewalsDueSoon,
    },
    workspaces,
    recentInvoices,
  });
});

router.post('/workspaces', async (req, res) => {
  const {
    name,
    subtitle = '',
    category,
    plan = 'Growth',
    billing_cycle = 'Monthly',
    package_price,
    owner_name,
    owner_email,
    owner_password,
    phone = '',
    address = '',
    gstin = '',
    currency_symbol = '₹',
    default_consultation_fee = 500,
  } = req.body || {};

  if (!name || !['healthcare', 'business'].includes(category) || !owner_name || !owner_email || !owner_password) {
    return res.status(400).json({ error: 'Workspace name, category, owner name, email, and password are required' });
  }

  const existingEmail = await db.get('SELECT id FROM users WHERE lower(email) = lower(?)', [owner_email.trim()]);
  if (existingEmail) {
    return res.status(409).json({ error: 'An account with this owner email already exists' });
  }

  const prefix = category === 'healthcare' ? 'WS-HC' : 'WS-BIZ';
  const code = await nextCode('workspaces', prefix);
  const price = package_price !== undefined ? Number(package_price) : PLAN_PRICES[plan] || 2499;
  const renewalDate = calcRenewalDate(null, billing_cycle);

  const wsId = await db.insert(
    `INSERT INTO workspaces (
      code, name, subtitle, category, plan, status, owner_name, owner_email, phone, address, gstin,
      currency_symbol, default_consultation_fee, billing_cycle, package_price, renewal_date, subscription_status,
      features_json, custom_categories_json, custom_units_json
    ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?)`,
    [
      code,
      name.trim(),
      subtitle.trim() || (category === 'healthcare' ? 'Clinic & Pharmacy Workspace' : 'Retail & Wholesale Stock ERP'),
      category,
      plan,
      owner_name.trim(),
      owner_email.trim().toLowerCase(),
      phone.trim(),
      address.trim(),
      gstin.trim().toUpperCase(),
      currency_symbol,
      category === 'healthcare' ? Number(default_consultation_fee) || 500 : 0,
      billing_cycle,
      price,
      renewalDate,
      JSON.stringify(defaultFeaturesFor(category, plan)),
      JSON.stringify(defaultCategoriesFor(category)),
      JSON.stringify(defaultUnitsFor(category)),
    ]
  );

  const hash = bcrypt.hashSync(owner_password, 10);
  await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      wsId,
      owner_name.trim(),
      owner_email.trim().toLowerCase(),
      hash,
      'owner',
      category === 'healthcare' ? 'Clinic Owner / Lead Doctor' : 'Business Owner',
      phone.trim(),
    ]
  );

  const created = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [wsId]));
  broadcastPlatformUpdate();
  res.status(201).json(created);
});

router.patch('/workspaces/:id', async (req, res) => {
  const existing = await db.get('SELECT * FROM workspaces WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Workspace not found' });

  const {
    status,
    plan,
    apply_plan_defaults = false,
    name,
    billing_cycle,
    package_price,
    renewal_date,
    subscription_status,
    features,
  } = req.body || {};

  const nextPlan = plan ?? existing.plan;
  let nextFeaturesJson = existing.features_json;
  if (features && typeof features === 'object') {
    nextFeaturesJson = JSON.stringify(features);
  } else if (plan && apply_plan_defaults) {
    nextFeaturesJson = JSON.stringify(defaultFeaturesFor(existing.category, nextPlan));
  }

  const nextPrice =
    package_price !== undefined
      ? Number(package_price)
      : plan && plan !== existing.plan
      ? PLAN_PRICES[nextPlan] || existing.package_price
      : existing.package_price;

  await db.run(
    `UPDATE workspaces
     SET status = ?, plan = ?, name = ?, billing_cycle = ?, package_price = ?, renewal_date = ?, subscription_status = ?, features_json = ?
     WHERE id = ?`,
    [
      status ?? existing.status,
      nextPlan,
      name ?? existing.name,
      billing_cycle ?? existing.billing_cycle,
      nextPrice,
      renewal_date ?? existing.renewal_date,
      subscription_status ?? existing.subscription_status,
      nextFeaturesJson,
      req.params.id,
    ]
  );
  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [req.params.id]));
  broadcastWorkspaceUpdate(updated.id, updated);
  broadcastPlatformUpdate();
  res.json(updated);
});

router.post('/workspaces/:id/renew', async (req, res) => {
  const existing = await db.get('SELECT * FROM workspaces WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Workspace not found' });

  const cycle = req.body?.billing_cycle || existing.billing_cycle || 'Monthly';
  const plan = req.body?.plan || existing.plan;
  const price = req.body?.package_price !== undefined ? Number(req.body.package_price) : PLAN_PRICES[plan] || existing.package_price;
  const newRenewalDate = calcRenewalDate(existing.renewal_date, cycle);

  await db.run(
    `UPDATE workspaces
     SET plan = ?, billing_cycle = ?, package_price = ?, renewal_date = ?, subscription_status = 'paid', status = 'active'
     WHERE id = ?`,
    [plan, cycle, price, newRenewalDate, existing.id]
  );

  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [existing.id]));
  broadcastWorkspaceUpdate(updated.id, updated);
  broadcastPlatformUpdate();
  res.json(updated);
});

router.delete('/workspaces/:id', async (req, res) => {
  const info = await db.run('DELETE FROM workspaces WHERE id = ?', [req.params.id]);
  if (info.changes === 0) return res.status(404).json({ error: 'Workspace not found' });
  broadcastPlatformUpdate();
  res.json({ deleted: true });
});

router.get('/backup', async (req, res) => {
  const [workspaces, users, patients, appointments, prescriptions, inventory, suppliers, purchase_orders, invoices, invoice_payments] = await Promise.all([
    db.all('SELECT * FROM workspaces ORDER BY id ASC'),
    db.all('SELECT id, workspace_id, name, email, role, staff_role, specialization, phone, active, created_at FROM users ORDER BY id ASC'),
    db.all('SELECT * FROM patients ORDER BY id ASC'),
    db.all('SELECT * FROM appointments ORDER BY id ASC'),
    db.all('SELECT * FROM prescriptions ORDER BY id ASC'),
    db.all('SELECT * FROM inventory ORDER BY id ASC'),
    db.all('SELECT * FROM suppliers ORDER BY id ASC'),
    db.all('SELECT * FROM purchase_orders ORDER BY id ASC'),
    db.all('SELECT * FROM invoices ORDER BY id ASC'),
    db.all('SELECT * FROM invoice_payments ORDER BY id ASC'),
  ]);
  res.json({
    exported_at: new Date().toISOString(),
    platform: 'VERALICA ERP',
    counts: {
      workspaces: workspaces.length,
      users: users.length,
      patients: patients.length,
      appointments: appointments.length,
      prescriptions: prescriptions.length,
      inventory: inventory.length,
      suppliers: suppliers.length,
      purchase_orders: purchase_orders.length,
      invoices: invoices.length,
      invoice_payments: invoice_payments.length,
    },
    data: { workspaces, users, patients, appointments, prescriptions, inventory, suppliers, purchase_orders, invoices, invoice_payments },
  });
});

export default router;
