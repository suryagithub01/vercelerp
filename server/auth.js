import jwt from 'jsonwebtoken';
import { db, parseWorkspace } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'veralica-erp-secret-change-in-prod';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, workspace_id: user.workspace_id, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export const ROLE_PRESETS = {
  owner: {
    dashboard: true, patients: true, appointments: true, prescriptions: true,
    inventory: true, suppliers: true, invoices: true, reports: true, settings: true, can_delete: true,
  },
  manager: {
    dashboard: true, patients: true, appointments: true, prescriptions: true,
    inventory: true, suppliers: true, invoices: true, reports: true, settings: false, can_delete: true,
  },
  doctor: {
    dashboard: true, patients: true, appointments: true, prescriptions: true,
    inventory: false, suppliers: false, invoices: false, reports: false, settings: false, can_delete: false,
  },
  receptionist: {
    dashboard: true, patients: true, appointments: true, prescriptions: false,
    inventory: false, suppliers: false, invoices: true, reports: false, settings: false, can_delete: false,
  },
  pharmacist: {
    dashboard: true, patients: true, appointments: false, prescriptions: true,
    inventory: true, suppliers: true, invoices: true, reports: false, settings: false, can_delete: false,
  },
  cashier: {
    dashboard: true, patients: false, appointments: false, prescriptions: false,
    inventory: true, suppliers: false, invoices: true, reports: false, settings: false, can_delete: false,
  },
  staff: {
    dashboard: true, patients: true, appointments: true, prescriptions: true,
    inventory: true, suppliers: true, invoices: true, reports: false, settings: false, can_delete: false,
  },
};

export function resolveUserPermissions(user) {
  if (!user) return {};
  if (user.role === 'super_admin' || user.role === 'owner') {
    return { ...ROLE_PRESETS.owner };
  }
  const key = user.staff_role || user.role || 'staff';
  const base = ROLE_PRESETS[key] || ROLE_PRESETS.staff;
  try {
    if (user.permissions_json) {
      return { ...base, ...JSON.parse(user.permissions_json) };
    }
  } catch {}
  return { ...base };
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // Strict End-to-End Privacy Isolation: Super Admin cannot impersonate or access any tenant workspace data
    const requestedWsId = payload.role === 'super_admin' ? null : payload.workspace_id;

    // Run user + workspace lookups in parallel (cuts auth latency in half!)
    const [user, ws] = await Promise.all([
      db.get(
        'SELECT id, workspace_id, name, email, role, staff_role, permissions_json, specialization, phone, active FROM users WHERE id = ?',
        [payload.id]
      ),
      requestedWsId ? db.get('SELECT * FROM workspaces WHERE id = ?', [requestedWsId]) : Promise.resolve(null),
    ]);

    if (!user || !Number(user.active)) {
      return res.status(401).json({ error: 'Account inactive or not found' });
    }
    req.user = { ...user, permissions: resolveUserPermissions(user) };

    if (requestedWsId) {
      if (!ws) {
        return res.status(404).json({ error: 'Workspace not found' });
      }
      if (user.role !== 'super_admin' && ws.status !== 'active') {
        return res.status(403).json({ error: 'This workspace is suspended or pending approval. Contact support.' });
      }
      req.workspace = parseWorkspace(ws);
      req.workspaceId = Number(ws.id);
    } else {
      req.workspace = null;
      req.workspaceId = null;
    }

    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireWorkspace(req, res, next) {
  if (req.user?.role === 'super_admin') {
    return res.status(403).json({
      error: 'End-to-End Privacy Mode: Super Admin cannot access tenant workspace operational data.',
    });
  }
  if (!req.workspaceId || !req.workspace) {
    return res.status(400).json({ error: 'No active workspace selected' });
  }
  next();
}

export function requireCategory(category) {
  return (req, res, next) => {
    if (!req.workspace || req.workspace.category !== category) {
      return res.status(403).json({ error: `This module is only available for ${category} workspaces` });
    }
    next();
  };
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}
