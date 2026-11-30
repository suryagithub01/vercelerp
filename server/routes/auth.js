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
import { requireAuth, requireRole, requireWorkspace, signToken, resolveUserPermissions, ROLE_PRESETS } from '../auth.js';
import { broadcastPlatformUpdate } from '../events.js';

const router = Router();

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = await db.get('SELECT * FROM users WHERE lower(email) = lower(?)', [email.trim()]);
  if (!user || !Number(user.active) || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  let workspace = null;
  if (user.workspace_id) {
    workspace = await db.get('SELECT * FROM workspaces WHERE id = ?', [user.workspace_id]);
    if (!workspace) {
      return res.status(403).json({ error: 'Workspace not found.' });
    }
    if (workspace.subscription_status === 'pending') {
      return res.status(403).json({ error: 'Your workspace is pending payment verification & activation. Please wait for confirmation.' });
    }
    if (workspace.status !== 'active') {
      return res.status(403).json({ error: 'Your workspace is currently suspended. Please contact support.' });
    }
  }

  const token = signToken(user);
  const { password_hash, ...safeUser } = user;
  res.json({ token, user: { ...safeUser, permissions: resolveUserPermissions(safeUser) }, workspace: parseWorkspace(workspace) });
});

router.post('/register-workspace', async (req, res) => {
  const {
    name,
    category,
    plan = 'Growth',
    billing_cycle = 'Monthly',
    owner_name,
    owner_email,
    password,
    phone = '',
    gstin = '',
    address = '',
  } = req.body || {};

  if (!name || !['healthcare', 'business'].includes(category) || !owner_name || !owner_email || !password) {
    return res.status(400).json({ error: 'Workspace name, category, owner name, email, and password are required' });
  }

  const existing = await db.get('SELECT id FROM users WHERE lower(email) = lower(?)', [owner_email.trim()]);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const prefix = category === 'healthcare' ? 'WS-HC' : 'WS-BIZ';
  const code = await nextCode('workspaces', prefix);
  const renewalDate = new Date();
  if (billing_cycle === 'Yearly') renewalDate.setFullYear(renewalDate.getFullYear() + 1);
  else if (billing_cycle === 'Quarterly') renewalDate.setMonth(renewalDate.getMonth() + 3);
  else renewalDate.setMonth(renewalDate.getMonth() + 1);

  const wsId = await db.insert(
    `INSERT INTO workspaces (
      code, name, subtitle, category, plan, status, owner_name, owner_email, phone, address, gstin,
      currency_symbol, default_consultation_fee, billing_cycle, package_price, renewal_date, subscription_status,
      features_json, custom_categories_json, custom_units_json
    ) VALUES (?, ?, ?, ?, ?, 'suspended', ?, ?, ?, ?, ?, '₹', ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    [
      code,
      name.trim(),
      category === 'healthcare' ? 'Clinic, Doctors & Pharmacy' : 'Retail & Wholesale Stock ERP',
      category,
      plan,
      owner_name.trim(),
      owner_email.trim().toLowerCase(),
      phone.trim(),
      address.trim(),
      gstin.trim().toUpperCase(),
      category === 'healthcare' ? 500 : 0,
      billing_cycle,
      PLAN_PRICES[plan] || 2499,
      renewalDate.toISOString().slice(0, 10),
      JSON.stringify(defaultFeaturesFor(category, plan)),
      JSON.stringify(defaultCategoriesFor(category)),
      JSON.stringify(defaultUnitsFor(category)),
    ]
  );

  const hash = bcrypt.hashSync(password, 10);
  await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      wsId,
      owner_name.trim(),
      owner_email.trim().toLowerCase(),
      hash,
      'owner',
      category === 'healthcare' ? 'Clinic Owner / Doctor' : 'Store Owner',
      phone.trim(),
    ]
  );

  const workspace = parseWorkspace(await db.get('SELECT * FROM workspaces WHERE id = ?', [wsId]));
  broadcastPlatformUpdate();

  res.status(201).json({
    pending: true,
    workspace_code: workspace.code,
    name: workspace.name,
    plan: workspace.plan,
    billing_cycle: workspace.billing_cycle,
    message: 'Your subscription request has been received! Once payment is verified and activated by our team, you can sign in with your email and password.',
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user, workspace: req.workspace });
});

router.get('/doctors', requireAuth, requireWorkspace, async (req, res) => {
  const doctors = await db.all(
    "SELECT id, name, email, specialization, phone, role FROM users WHERE workspace_id = ? AND role IN ('doctor', 'owner') AND active = 1 ORDER BY name",
    [req.workspaceId]
  );
  res.json(doctors);
});

router.get('/users', requireAuth, requireWorkspace, requireRole('owner', 'super_admin'), async (req, res) => {
  const users = await db.all(
    'SELECT id, workspace_id, name, email, role, staff_role, permissions_json, specialization, phone, active, created_at FROM users WHERE workspace_id = ? ORDER BY id ASC',
    [req.workspaceId]
  );
  res.json(users.map((u) => ({ ...u, permissions: resolveUserPermissions(u) })));
});

router.post('/users', requireAuth, requireWorkspace, requireRole('owner', 'super_admin'), async (req, res) => {
  const { name, email, password, role, staff_role = '', permissions = null, specialization = '', phone = '' } = req.body || {};
  const allowedRoles = req.workspace.category === 'healthcare' ? ['owner', 'doctor', 'staff'] : ['owner', 'staff'];
  const normalizedRole = role === 'doctor' && req.workspace.category === 'healthcare' ? 'doctor' : role === 'owner' ? 'owner' : 'staff';
  const resolvedStaffRole = staff_role || (allowedRoles.includes(role) ? role : 'staff');
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  const permsJson = permissions && typeof permissions === 'object'
    ? JSON.stringify(permissions)
    : JSON.stringify(ROLE_PRESETS[resolvedStaffRole] || ROLE_PRESETS.staff);
  try {
    const hash = bcrypt.hashSync(password, 10);
    const id = await db.insert(
      'INSERT INTO users (workspace_id, name, email, password_hash, role, staff_role, permissions_json, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.workspaceId, name.trim(), email.trim().toLowerCase(), hash, normalizedRole, resolvedStaffRole, permsJson, specialization.trim(), phone.trim()]
    );
    const user = await db.get(
      'SELECT id, workspace_id, name, email, role, staff_role, permissions_json, specialization, phone, active, created_at FROM users WHERE id = ?',
      [id]
    );
    res.status(201).json({ ...user, permissions: resolveUserPermissions(user) });
  } catch (err) {
    if (String(err.message).toLowerCase().includes('unique') || String(err.code) === '23505') {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.patch('/users/:id', requireAuth, requireWorkspace, requireRole('owner', 'super_admin'), async (req, res) => {
  const existing = await db.get('SELECT * FROM users WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (!existing) return res.status(404).json({ error: 'User not found in this workspace' });

  const { name, role, staff_role, permissions, specialization, phone, active, password } = req.body || {};
  const newHash = password ? bcrypt.hashSync(password, 10) : existing.password_hash;
  const nextStaffRole = staff_role !== undefined ? staff_role : (existing.staff_role || existing.role);
  const nextRole = role ? (role === 'owner' ? 'owner' : role === 'doctor' && req.workspace.category === 'healthcare' ? 'doctor' : 'staff') : existing.role;
  const nextPermsJson = permissions && typeof permissions === 'object'
    ? JSON.stringify(permissions)
    : (staff_role !== undefined && ROLE_PRESETS[staff_role] ? JSON.stringify(ROLE_PRESETS[staff_role]) : (existing.permissions_json || ''));

  await db.run(
    'UPDATE users SET name = ?, role = ?, staff_role = ?, permissions_json = ?, specialization = ?, phone = ?, active = ?, password_hash = ? WHERE id = ? AND workspace_id = ?',
    [
      name ?? existing.name,
      nextRole,
      nextStaffRole,
      nextPermsJson,
      specialization ?? existing.specialization,
      phone ?? existing.phone,
      active !== undefined ? (active ? 1 : 0) : existing.active,
      newHash,
      req.params.id,
      req.workspaceId,
    ]
  );
  const updated = await db.get(
    'SELECT id, workspace_id, name, email, role, staff_role, permissions_json, specialization, phone, active, created_at FROM users WHERE id = ?',
    [req.params.id]
  );
  res.json({ ...updated, permissions: resolveUserPermissions(updated) });
});

router.delete('/users/:id', requireAuth, requireWorkspace, requireRole('owner', 'super_admin'), async (req, res) => {
  if (Number(req.params.id) === Number(req.user.id)) {
    return res.status(400).json({ error: 'You cannot delete your own active account' });
  }
  const info = await db.run('DELETE FROM users WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspaceId]);
  if (info.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ deleted: true });
});

export default router;
