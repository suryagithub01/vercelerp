import { Router } from 'express';
import crypto from 'node:crypto';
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
import {
  getAppBaseUrl,
  isMailerConfigured,
  getPlatformEmailConfig,
  resetMailerCache,
  sendPaymentRequestEmail,
  sendApprovalCredentialsEmail,
  sendTestEmail,
} from '../mailer.js';
import { buildStructuredCsv } from '../csv.js';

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
  // Zero-Access Privacy Mode: Super Admin only sees tenant account & subscription metadata — NEVER tenant operational/billing/patient data
  const rawWorkspaces = await db.all(`
    SELECT w.id, w.code, w.name, w.subtitle, w.category, w.plan, w.status,
           w.owner_name, w.owner_email, w.phone, w.gstin, w.currency_symbol,
           w.billing_cycle, w.package_price, w.renewal_date, w.subscription_status,
           w.payment_ref, w.payment_notes, w.payment_requested_at, w.payment_submitted_at, w.payment_token,
           w.features_json, w.created_at,
           (SELECT COUNT(*) FROM users u WHERE u.workspace_id = w.id) as user_count
    FROM workspaces w
    ORDER BY w.id DESC
  `);

  const workspaces = rawWorkspaces.map(parseWorkspace);
  const mrr = workspaces
    .filter((w) => w.status === 'active')
    .reduce((sum, w) => sum + Number(w.package_price || 0), 0);
  const healthcareCount = workspaces.filter((w) => w.category === 'healthcare').length;
  const businessCount = workspaces.filter((w) => w.category === 'business').length;
  const activeCount = workspaces.filter((w) => w.status === 'active').length;
  const pendingCount = workspaces.filter((w) => ['pending', 'payment_sent', 'payment_submitted'].includes(w.subscription_status)).length;
  const in15Days = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  const renewalsDueSoon = workspaces.filter((w) => w.renewal_date && w.renewal_date <= in15Days).length;
  const userCountRow = await db.get("SELECT COUNT(*) as c FROM users WHERE role != 'super_admin'");
  const totalUsers = Number(userCountRow?.c || 0);

  const [notifications, emailLogs] = await Promise.all([
    db.all('SELECT * FROM admin_notifications ORDER BY id DESC LIMIT 30'),
    db.all('SELECT * FROM email_logs ORDER BY id DESC LIMIT 20'),
  ]);
  const unreadNotifications = notifications.filter((n) => !Number(n.is_read)).length;

  res.json({
    privacy_mode: 'end_to_end_isolated',
    encryption: 'AES-256-GCM (Per-Workspace Key Isolation)',
    mailerConfigured: await isMailerConfigured(),
    stats: {
      totalWorkspaces: workspaces.length,
      activeWorkspaces: activeCount,
      pendingWorkspaces: pendingCount,
      healthcareWorkspaces: healthcareCount,
      businessWorkspaces: businessCount,
      totalUsers,
      monthlyRecurringRevenue: Number(mrr.toFixed(2)),
      renewalsDueSoon,
      unreadNotifications,
    },
    notifications,
    emailLogs,
    workspaces,
  });
});

router.post('/notifications/read-all', async (req, res) => {
  await db.run('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0');
  res.json({ ok: true });
});

router.patch('/notifications/:id/read', async (req, res) => {
  await db.run('UPDATE admin_notifications SET is_read = 1 WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

router.post('/workspaces/:id/send-payment-mail', async (req, res) => {
  const existing = await db.get('SELECT * FROM workspaces WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Workspace not found' });

  const { upi_id = '', payment_link = '', amount, notes = '' } = req.body || {};
  let token = existing.payment_token;
  if (!token) {
    token = crypto.randomBytes(16).toString('hex');
  }

  const nextStatus = existing.subscription_status === 'pending' ? 'payment_sent' : existing.subscription_status;
  const nowIso = new Date().toISOString();
  await db.run(
    'UPDATE workspaces SET payment_token = ?, payment_requested_at = ?, subscription_status = ? WHERE id = ?',
    [token, nowIso, nextStatus, existing.id]
  );

  const cfg = await getPlatformEmailConfig();
  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [existing.id]));
  const confirmUrl = `${getAppBaseUrl(req)}/?pay_confirm=${token}`;
  const emailResult = await sendPaymentRequestEmail({
    workspace: updated,
    paymentInfo: {
      upi_id: String(upi_id || cfg.admin_upi_id || '').trim(),
      payment_link: String(payment_link || cfg.admin_payment_link || '').trim(),
      amount: amount ?? updated.package_price,
      notes: String(notes || '').trim(),
    },
    confirmUrl,
  });

  broadcastPlatformUpdate();
  res.json({ ok: true, workspace: updated, confirmUrl, emailResult });
});

router.post('/workspaces/:id/approve', async (req, res) => {
  const existing = await db.get('SELECT * FROM workspaces WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Workspace not found' });

  const owner = await db.get(
    "SELECT id, email, name FROM users WHERE workspace_id = ? AND role = 'owner' ORDER BY id ASC LIMIT 1",
    [existing.id]
  );
  if (!owner) {
    return res.status(404).json({ error: 'Workspace owner user account not found' });
  }

  const providedPassword = String(req.body?.password || '').trim();
  const finalPassword = providedPassword || `Veralica@${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const hash = bcrypt.hashSync(finalPassword, 10);
  const renewalDate = calcRenewalDate(existing.renewal_date, existing.billing_cycle);

  await db.run('UPDATE users SET password_hash = ?, active = 1 WHERE id = ?', [hash, owner.id]);
  await db.run(
    `UPDATE workspaces SET status = 'active', subscription_status = 'paid', renewal_date = ? WHERE id = ?`,
    [renewalDate, existing.id]
  );
  await db.run('UPDATE admin_notifications SET is_read = 1 WHERE workspace_id = ?', [existing.id]);

  const updated = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [existing.id]));
  const loginUrl = `${getAppBaseUrl(req)}/`;
  const emailResult = await sendApprovalCredentialsEmail({
    workspace: updated,
    email: owner.email,
    password: finalPassword,
    loginUrl,
  });

  broadcastWorkspaceUpdate(updated.id, updated);
  broadcastPlatformUpdate();

  res.json({
    ok: true,
    workspace: updated,
    credentials: { email: owner.email, password: finalPassword },
    emailResult,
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

router.get('/email-settings', async (req, res) => {
  const cfg = await getPlatformEmailConfig();
  res.json({
    gmail_user: cfg.gmail_user,
    has_app_password: Boolean(cfg.gmail_app_password),
    super_admin_email: cfg.super_admin_email,
    mail_from: cfg.mail_from,
    smtp_host: cfg.smtp_host,
    smtp_port: cfg.smtp_port,
    smtp_user: cfg.smtp_user,
    has_smtp_pass: Boolean(cfg.smtp_pass),
    admin_upi_id: cfg.admin_upi_id,
    admin_payment_link: cfg.admin_payment_link,
    mailerConfigured: await isMailerConfigured(),
  });
});

router.put('/email-settings', async (req, res) => {
  const allowedKeys = [
    'gmail_user',
    'gmail_app_password',
    'super_admin_email',
    'mail_from',
    'smtp_host',
    'smtp_port',
    'smtp_user',
    'smtp_pass',
    'admin_upi_id',
    'admin_payment_link',
  ];
  const body = req.body || {};
  for (const key of allowedKeys) {
    if (body[key] === undefined) continue;
    // Do not overwrite secret passwords with empty string unless explicitly clearing
    if ((key === 'gmail_app_password' || key === 'smtp_pass') && String(body[key]).trim() === '') {
      continue;
    }
    const val = String(body[key]).trim();
    const existing = await db.get('SELECT key FROM platform_settings WHERE key = ?', [key]);
    if (existing) {
      await db.run('UPDATE platform_settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?', [val, key]);
    } else {
      await db.insert('INSERT INTO platform_settings (key, value) VALUES (?, ?)', [key, val]);
    }
  }
  resetMailerCache();
  res.json({ ok: true, mailerConfigured: await isMailerConfigured() });
});

router.post('/email-settings/test', async (req, res) => {
  const cfg = await getPlatformEmailConfig();
  const to = String(req.body?.to || cfg.super_admin_email || cfg.gmail_user || req.user?.email || '').trim();
  if (!to) {
    return res.status(400).json({ error: 'Please provide a recipient email or configure Super Admin Email first.' });
  }
  const result = await sendTestEmail(to);
  if (!result.sent) {
    return res.status(400).json({ error: result.error || result.reason || 'Failed to send test email' });
  }
  res.json({ ok: true, to, message: `Test email sent to ${to}` });
});

router.get('/export-csv', async (req, res) => {
  const [workspaces, users] = await Promise.all([
    db.all(
      'SELECT id, code, name, category, plan, status, owner_name, owner_email, phone, gstin, billing_cycle, package_price, renewal_date, subscription_status, payment_ref, created_at FROM workspaces ORDER BY id ASC'
    ),
    db.all(
      'SELECT id, workspace_id, name, email, role, staff_role, phone, active, created_at FROM users ORDER BY id ASC'
    ),
  ]);

  const csv = buildStructuredCsv([
    {
      title: 'WORKSPACES',
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'code', label: 'Workspace Code' },
        { key: 'name', label: 'Organization Name' },
        { key: 'category', label: 'Category' },
        { key: 'plan', label: 'Plan' },
        { key: 'status', label: 'Status' },
        { key: 'subscription_status', label: 'Subscription Status' },
        { key: 'billing_cycle', label: 'Billing Cycle' },
        { key: 'package_price', label: 'Package Price' },
        { key: 'renewal_date', label: 'Renewal Date' },
        { key: 'owner_name', label: 'Owner Name' },
        { key: 'owner_email', label: 'Owner Email' },
        { key: 'phone', label: 'Phone' },
        { key: 'gstin', label: 'GSTIN' },
        { key: 'payment_ref', label: 'Payment Ref / UTR' },
        { key: 'created_at', label: 'Created At' },
      ],
      rows: workspaces,
    },
    {
      title: 'PLATFORM USERS',
      columns: [
        { key: 'id', label: 'User ID' },
        { key: 'workspace_id', label: 'Workspace ID' },
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role' },
        { key: 'staff_role', label: 'Staff Role' },
        { key: 'phone', label: 'Phone' },
        { key: 'active', label: 'Active' },
        { key: 'created_at', label: 'Created At' },
      ],
      rows: users,
    },
  ]);

  const filename = `veralica-platform-data-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

router.get('/backup', async (req, res) => {
  // Zero-Access Privacy Mode: Super Admin backup contains ONLY account & subscription metadata — never tenant business/patient data
  const [workspaces, users] = await Promise.all([
    db.all(
      'SELECT id, code, name, category, plan, status, owner_name, owner_email, phone, billing_cycle, package_price, renewal_date, subscription_status, created_at FROM workspaces ORDER BY id ASC'
    ),
    db.all(
      'SELECT id, workspace_id, name, email, role, staff_role, active, created_at FROM users ORDER BY id ASC'
    ),
  ]);
  res.json({
    exported_at: new Date().toISOString(),
    platform: 'VERALICA ERP',
    privacy_mode: 'metadata_only_e2e_isolated',
    counts: {
      workspaces: workspaces.length,
      users: users.length,
    },
    data: { workspaces, users },
  });
});

export default router;
