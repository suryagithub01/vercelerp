import path from 'node:path';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PG_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const isPostgres = Boolean(PG_URL);

let pgPool = null;
let sqliteDb = null;

async function getDriver() {
  if (isPostgres) {
    if (!pgPool) {
      const pg = await import('pg');
      const Pool = pg.default?.Pool || pg.Pool;
      const isLocal = PG_URL.includes('localhost') || PG_URL.includes('127.0.0.1');
      pgPool = new Pool({
        connectionString: PG_URL,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 5,
      });
    }
    return { type: 'pg', pool: pgPool };
  }
  if (!sqliteDb) {
    const { DatabaseSync } = await import('node:sqlite');
    const dataDir = path.join(__dirname, 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = process.env.ERP_DB_PATH || path.join(dataDir, 'medbiz_saas.sqlite');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
  }
  return { type: 'sqlite', sqlite: sqliteDb };
}

function toPgSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

export const db = {
  async get(sql, params = []) {
    const drv = await getDriver();
    if (drv.type === 'pg') {
      const res = await drv.pool.query(toPgSql(sql), params);
      return res.rows[0] || null;
    }
    return drv.sqlite.prepare(sql).get(...params) || null;
  },

  async all(sql, params = []) {
    const drv = await getDriver();
    if (drv.type === 'pg') {
      const res = await drv.pool.query(toPgSql(sql), params);
      return res.rows;
    }
    return drv.sqlite.prepare(sql).all(...params);
  },

  async run(sql, params = []) {
    const drv = await getDriver();
    if (drv.type === 'pg') {
      const res = await drv.pool.query(toPgSql(sql), params);
      return { changes: res.rowCount || 0 };
    }
    const info = drv.sqlite.prepare(sql).run(...params);
    return { changes: info.changes || 0, lastInsertRowid: Number(info.lastInsertRowid || 0) };
  },

  async insert(sql, params = []) {
    const drv = await getDriver();
    if (drv.type === 'pg') {
      const pgSql = toPgSql(sql.trim().replace(/;$/, '')) + ' RETURNING id';
      const res = await drv.pool.query(pgSql, params);
      return Number(res.rows[0]?.id);
    }
    const info = drv.sqlite.prepare(sql).run(...params);
    return Number(info.lastInsertRowid);
  },

  async exec(sql) {
    const drv = await getDriver();
    if (drv.type === 'pg') {
      await drv.pool.query(sql);
    } else {
      drv.sqlite.exec(sql);
    }
  },
};

export const PLAN_PRICES = {
  Starter: 999,
  Growth: 2499,
  Enterprise: 4999,
};

export function defaultFeaturesFor(category, plan = 'Growth') {
  const isStarter = plan === 'Starter';
  if (category === 'healthcare') {
    return {
      patients: true,
      delete_patients: !isStarter,
      appointments: true,
      prescriptions: true,
      inventory: !isStarter,
      suppliers: !isStarter,
      gst_invoicing: true,
      pos_slip: true,
      whatsapp_alerts: true,
      analytics: !isStarter,
      expiry_alerts: !isStarter,
      team_management: !isStarter,
    };
  }
  return {
    inventory: true,
    suppliers: !isStarter,
    gst_invoicing: true,
    pos_slip: true,
    analytics: !isStarter,
    expiry_alerts: !isStarter,
    team_management: !isStarter,
  };
}

export function defaultRxConfig() {
  return {
    show_logo: true,
    show_address: true,
    show_reg_no: true,
    show_vitals: true,
    show_allergies: true,
    show_signature: true,
    header_note: '',
  };
}

export function defaultCategoriesFor(category) {
  return category === 'healthcare'
    ? ['Medicine', 'Medical Supply', 'Equipment', 'Diagnostics']
    : ['Electronics', 'Groceries', 'Apparel', 'Hardware', 'Retail Goods'];
}

export function defaultUnitsFor(category) {
  return category === 'healthcare'
    ? ['Strip', 'Bottle', 'Box', 'Pack', 'Vial', 'Unit']
    : ['Piece', 'Box', 'Pack', 'Kg', 'Litre', 'Bag', 'Carton'];
}

export function parseWorkspace(ws) {
  if (!ws) return null;
  let features = defaultFeaturesFor(ws.category, ws.plan);
  let custom_categories = defaultCategoriesFor(ws.category);
  let custom_units = defaultUnitsFor(ws.category);
  let rx_config = defaultRxConfig();
  try {
    if (ws.features_json) features = { ...features, ...JSON.parse(ws.features_json) };
  } catch {}
  try {
    if (ws.custom_categories_json) {
      const parsed = JSON.parse(ws.custom_categories_json);
      if (Array.isArray(parsed) && parsed.length) custom_categories = parsed;
    }
  } catch {}
  try {
    if (ws.custom_units_json) {
      const parsed = JSON.parse(ws.custom_units_json);
      if (Array.isArray(parsed) && parsed.length) custom_units = parsed;
    }
  } catch {}
  try {
    if (ws.rx_config_json) rx_config = { ...rx_config, ...JSON.parse(ws.rx_config_json) };
  } catch {}
  return {
    ...ws,
    id: Number(ws.id),
    package_price: Number(ws.package_price || 0),
    default_consultation_fee: Number(ws.default_consultation_fee || 0),
    total_revenue: ws.total_revenue !== undefined ? Number(ws.total_revenue) : undefined,
    user_count: ws.user_count !== undefined ? Number(ws.user_count) : undefined,
    invoice_count: ws.invoice_count !== undefined ? Number(ws.invoice_count) : undefined,
    patient_count: ws.patient_count !== undefined ? Number(ws.patient_count) : undefined,
    sku_count: ws.sku_count !== undefined ? Number(ws.sku_count) : undefined,
    brand_color: ws.brand_color || (ws.category === 'healthcare' ? 'teal' : 'indigo'),
    print_footer: ws.print_footer || `Thank you for visiting ${ws.name}.`,
    upi_id: ws.upi_id || '',
    upi_name: ws.upi_name || ws.name || '',
    features,
    custom_categories,
    custom_units,
    rx_config,
  };
}

let initPromise = null;

export function ensureDbReady() {
  if (!initPromise) {
    initPromise = initDb().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function initDb() {
  // Fast-path for already-migrated cloud PostgreSQL (avoids sequential DDL round-trips on cold start)
  if (isPostgres) {
    const check = await db.get("SELECT to_regclass('public.platform_settings') as t");
    if (check?.t) {
      return;
    }
  }

  const pk = isPostgres ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const num = isPostgres ? 'DOUBLE PRECISION' : 'REAL';
  const nowDefault = isPostgres ? "DEFAULT to_char(NOW(), 'YYYY-MM-DD HH24:MI:SS')" : "DEFAULT (datetime('now'))";

  const statements = [
    `CREATE TABLE IF NOT EXISTS workspaces (
      id ${pk},
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      subtitle TEXT DEFAULT '',
      category TEXT NOT NULL CHECK(category IN ('healthcare', 'business')),
      plan TEXT NOT NULL DEFAULT 'Growth' CHECK(plan IN ('Starter', 'Growth', 'Enterprise')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      owner_name TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      gstin TEXT DEFAULT '',
      currency_symbol TEXT NOT NULL DEFAULT '₹',
      default_consultation_fee ${num} NOT NULL DEFAULT 500,
      billing_cycle TEXT NOT NULL DEFAULT 'Monthly',
      package_price ${num} NOT NULL DEFAULT 2499,
      renewal_date TEXT DEFAULT '',
      subscription_status TEXT NOT NULL DEFAULT 'paid',
      features_json TEXT DEFAULT '',
      custom_categories_json TEXT DEFAULT '',
      custom_units_json TEXT DEFAULT '',
      logo_url TEXT DEFAULT '',
      brand_color TEXT DEFAULT '',
      reg_number TEXT DEFAULT '',
      print_footer TEXT DEFAULT '',
      rx_config_json TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id ${pk},
      workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('super_admin', 'owner', 'doctor', 'staff')),
      specialization TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      active INTEGER DEFAULT 1,
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS patients (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      patient_code TEXT NOT NULL,
      name TEXT NOT NULL,
      dob TEXT DEFAULT '',
      gender TEXT DEFAULT 'Other',
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      blood_group TEXT DEFAULT '',
      address TEXT DEFAULT '',
      allergies TEXT DEFAULT '',
      medical_history TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS appointments (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      doctor_id INTEGER NOT NULL REFERENCES users(id),
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'checked_in', 'completed', 'cancelled')),
      notes TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS suppliers (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      contact_person TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      gstin TEXT DEFAULT '',
      address TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS inventory (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      unit TEXT NOT NULL DEFAULT 'Unit',
      batch_number TEXT DEFAULT '',
      expiry_date TEXT DEFAULT '',
      cost_price ${num} NOT NULL DEFAULT 0,
      selling_price ${num} NOT NULL DEFAULT 0,
      gst_rate ${num} NOT NULL DEFAULT 12,
      quantity INTEGER NOT NULL DEFAULT 0,
      reorder_level INTEGER NOT NULL DEFAULT 10,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      updated_at TEXT ${nowDefault},
      UNIQUE(workspace_id, sku)
    )`,
    `CREATE TABLE IF NOT EXISTS stock_movements (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      inventory_id INTEGER NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
      change_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_type TEXT DEFAULT '',
      reference_id INTEGER,
      user_id INTEGER REFERENCES users(id),
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS prescriptions (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      rx_number TEXT NOT NULL,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      doctor_id INTEGER NOT NULL REFERENCES users(id),
      appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
      diagnosis TEXT NOT NULL,
      vitals TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'dispensed')),
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS prescription_items (
      id ${pk},
      prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
      inventory_id INTEGER REFERENCES inventory(id) ON DELETE SET NULL,
      medicine_name TEXT NOT NULL,
      dosage TEXT DEFAULT '',
      frequency TEXT DEFAULT '',
      duration TEXT DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS purchase_orders (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      po_number TEXT NOT NULL,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      order_date TEXT NOT NULL,
      expected_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ordered' CHECK(status IN ('ordered', 'received', 'cancelled')),
      subtotal ${num} NOT NULL DEFAULT 0,
      tax_total ${num} NOT NULL DEFAULT 0,
      grand_total ${num} NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS purchase_order_items (
      id ${pk},
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      inventory_id INTEGER NOT NULL REFERENCES inventory(id),
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_cost ${num} NOT NULL,
      gst_rate ${num} NOT NULL DEFAULT 12,
      line_total ${num} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS invoices (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      invoice_number TEXT NOT NULL,
      invoice_type TEXT NOT NULL DEFAULT 'clinic' CHECK(invoice_type IN ('clinic', 'business')),
      patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT DEFAULT '',
      customer_gstin TEXT DEFAULT '',
      prescription_id INTEGER REFERENCES prescriptions(id) ON DELETE SET NULL,
      subtotal ${num} NOT NULL DEFAULT 0,
      tax_total ${num} NOT NULL DEFAULT 0,
      discount ${num} NOT NULL DEFAULT 0,
      grand_total ${num} NOT NULL DEFAULT 0,
      paid_amount ${num} NOT NULL DEFAULT 0,
      payment_method TEXT DEFAULT 'UPI',
      status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid', 'partial', 'unpaid')),
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS invoice_items (
      id ${pk},
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      inventory_id INTEGER REFERENCES inventory(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      hsn_code TEXT DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price ${num} NOT NULL DEFAULT 0,
      gst_rate ${num} NOT NULL DEFAULT 0,
      tax_amount ${num} NOT NULL DEFAULT 0,
      line_total ${num} NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS invoice_payments (
      id ${pk},
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      amount ${num} NOT NULL DEFAULT 0,
      payment_method TEXT DEFAULT 'UPI',
      note TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS admin_notifications (
      id ${pk},
      workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      meta_json TEXT DEFAULT '{}',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS password_resets (
      id ${pk},
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS email_logs (
      id ${pk},
      workspace_id INTEGER REFERENCES workspaces(id) ON DELETE SET NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'general',
      status TEXT NOT NULL DEFAULT 'sent',
      error_message TEXT DEFAULT '',
      created_at TEXT ${nowDefault}
    )`,
    `CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT DEFAULT '',
      updated_at TEXT ${nowDefault}
    )`,
  ];

  for (const stmt of statements) {
    await db.exec(stmt);
  }

  // Additive column migrations (100% safe for existing Neon Postgres & SQLite data)
  const migrations = [
    ['workspaces', 'upi_id', "TEXT DEFAULT ''"],
    ['workspaces', 'upi_name', "TEXT DEFAULT ''"],
    ['inventory', 'barcode', "TEXT DEFAULT ''"],
    ['invoices', 'return_status', "TEXT DEFAULT 'none'"],
    ['invoices', 'returned_amount', `${num} DEFAULT 0`],
    ['users', 'staff_role', "TEXT DEFAULT ''"],
    ['users', 'permissions_json', "TEXT DEFAULT ''"],
    ['workspaces', 'payment_ref', "TEXT DEFAULT ''"],
    ['workspaces', 'payment_notes', "TEXT DEFAULT ''"],
    ['workspaces', 'payment_requested_at', "TEXT DEFAULT ''"],
    ['workspaces', 'payment_submitted_at', "TEXT DEFAULT ''"],
    ['workspaces', 'payment_token', "TEXT DEFAULT ''"],
  ];

  for (const [table, col, def] of migrations) {
    try {
      if (isPostgres) {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${def}`);
      } else {
        await db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
      }
    } catch {
      // Column already exists (SQLite)
    }
  }

  await seedIfEmpty();
}

async function seedIfEmpty() {
  const row = await db.get('SELECT COUNT(*) as c FROM users');
  if (Number(row?.c || 0) > 0) return;

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  const today = new Date();
  const fmtDate = (d) => d.toISOString().slice(0, 10);
  const addDays = (days) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return fmtDate(d);
  };

  await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [null, 'Veralica Super Admin', 'superadmin@medbiz.com', hash('super123'), 'super_admin', 'VERALICA Platform Owner', '+91 90000 00001']
  );

  const hcWsId = await db.insert(
    `INSERT INTO workspaces (
      code, name, subtitle, category, plan, status, owner_name, owner_email, phone, address, gstin,
      currency_symbol, default_consultation_fee, billing_cycle, package_price, renewal_date, subscription_status,
      features_json, custom_categories_json, custom_units_json
    ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, '₹', ?, ?, ?, ?, 'paid', ?, ?, ?)`,
    [
      'WS-HC-001',
      'CityCare Multi-Specialty Clinic',
      'OPD Consultation, Diagnostics & In-House Pharmacy',
      'healthcare',
      'Enterprise',
      'Dr. Priya Sharma',
      'clinic@medbiz.com',
      '+91 80 4123 8900',
      '42 Health Park Avenue, Indiranagar, Bengaluru 560038',
      '29AABCC1234F1Z5',
      500,
      'Yearly',
      4999,
      addDays(180),
      JSON.stringify(defaultFeaturesFor('healthcare', 'Enterprise')),
      JSON.stringify(defaultCategoriesFor('healthcare')),
      JSON.stringify(defaultUnitsFor('healthcare')),
    ]
  );

  const bizWsId = await db.insert(
    `INSERT INTO workspaces (
      code, name, subtitle, category, plan, status, owner_name, owner_email, phone, address, gstin,
      currency_symbol, default_consultation_fee, billing_cycle, package_price, renewal_date, subscription_status,
      features_json, custom_categories_json, custom_units_json
    ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, '₹', ?, ?, ?, ?, 'paid', ?, ?, ?)`,
    [
      'WS-BIZ-001',
      'PrimeMart Retail & Wholesale',
      'Supermarket, Electronics & FMCG Stock Distribution',
      'business',
      'Growth',
      'Aarav Mehta',
      'retail@medbiz.com',
      '+91 80 4987 2200',
      '108 Commercial Street, MG Road, Bengaluru 560001',
      '29AADCP7890K1Z2',
      0,
      'Monthly',
      2499,
      addDays(12),
      JSON.stringify(defaultFeaturesFor('business', 'Growth')),
      JSON.stringify(defaultCategoriesFor('business')),
      JSON.stringify(defaultUnitsFor('business')),
    ]
  );

  const hcOwnerId = await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'Dr. Priya Sharma', 'clinic@medbiz.com', hash('clinic123'), 'owner', 'Clinic Owner & MD Internal Medicine', '+91 98450 22222']
  );
  const hcDoc2Id = await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'Dr. Rohan Nair', 'rohan@citycare.com', hash('doctor123'), 'doctor', 'Pediatrics & General Care', '+91 98450 33333']
  );
  const hcStaffId = await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'Kavya Rao', 'pharmacist@citycare.com', hash('staff123'), 'staff', 'Chief Pharmacist', '+91 98450 44444']
  );

  const bizOwnerId = await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'Aarav Mehta', 'retail@medbiz.com', hash('retail123'), 'owner', 'Store Owner & Managing Director', '+91 98450 11111']
  );
  const bizStaffId = await db.insert(
    'INSERT INTO users (workspace_id, name, email, password_hash, role, specialization, phone) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'Siddharth Verma', 'cashier@primemart.com', hash('staff123'), 'staff', 'Inventory & POS Manager', '+91 98450 55555']
  );

  const hcSup1 = await db.insert(
    'INSERT INTO suppliers (workspace_id, name, contact_person, phone, email, gstin, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'Apex Pharma Distributors', 'Suresh Kulkarni', '+91 99001 23456', 'orders@apexpharma.in', '29AADCA4567E1Z2', 'Peenya Industrial Estate, Bengaluru']
  );

  const hcMed1 = await db.insert(
    'INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'MED-001', 'Paracetamol 650mg (Strip of 15)', 'Medicine', 'Strip', 'PCM-2026A', addDays(320), 22, 35, 12, 140, 30, hcSup1]
  );
  await db.insert(
    'INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'MED-002', 'Amoxicillin 500mg Capsules (Strip of 10)', 'Medicine', 'Strip', 'AMX-2026B', addDays(22), 58, 95, 12, 14, 25, hcSup1]
  );
  const hcMed3 = await db.insert(
    'INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'MED-003', 'Metformin 500mg SR (Strip of 15)', 'Medicine', 'Strip', 'MET-2026C', addDays(390), 34, 60, 5, 85, 20, hcSup1]
  );
  const hcMed4 = await db.insert(
    'INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'MED-004', 'Vitamin D3 60K IU (Pack of 4)', 'Medicine', 'Pack', 'VD3-442', addDays(260), 75, 135, 12, 60, 20, hcSup1]
  );
  const hcMed5 = await db.insert(
    'INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'SUP-001', 'N95 Surgical Masks (Box of 20)', 'Medical Supply', 'Box', 'N95-882', addDays(480), 240, 399, 12, 7, 15, hcSup1]
  );

  const pat1 = await db.insert(
    'INSERT INTO patients (workspace_id, patient_code, name, dob, gender, phone, email, blood_group, address, allergies, medical_history) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'PAT-0001', 'Vikram Deshmukh', '1988-04-14', 'Male', '+91 98111 22334', 'vikram.d@example.com', 'O+', 'Indiranagar, Bengaluru', 'Penicillin', 'Mild seasonal asthma']
  );
  const pat2 = await db.insert(
    'INSERT INTO patients (workspace_id, patient_code, name, dob, gender, phone, email, blood_group, address, allergies, medical_history) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'PAT-0002', 'Ananya Iyer', '1994-09-22', 'Female', '+91 98222 33445', 'ananya.iyer@example.com', 'B+', 'Koramangala, Bengaluru', 'None', 'Type 2 Diabetes (controlled)']
  );
  const pat3 = await db.insert(
    'INSERT INTO patients (workspace_id, patient_code, name, dob, gender, phone, email, blood_group, address, allergies, medical_history) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'PAT-0003', 'Rajesh Khanna', '1976-12-03', 'Male', '+91 98333 44556', 'rajesh.k@example.com', 'A+', 'Jayanagar, Bengaluru', 'Sulfa drugs', 'Hypertension']
  );

  const apt1 = await db.insert(
    'INSERT INTO appointments (workspace_id, patient_id, doctor_id, appointment_date, appointment_time, reason, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, pat1, hcOwnerId, fmtDate(today), '10:00', 'Fever & body ache follow-up', 'completed', 'Vitals stable']
  );
  await db.insert(
    'INSERT INTO appointments (workspace_id, patient_id, doctor_id, appointment_date, appointment_time, reason, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, pat2, hcOwnerId, fmtDate(today), '11:30', 'Quarterly Diabetes HbA1c review', 'checked_in', 'Fasting sugar checked']
  );
  await db.insert(
    'INSERT INTO appointments (workspace_id, patient_id, doctor_id, appointment_date, appointment_time, reason, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, pat3, hcDoc2Id, fmtDate(today), '14:30', 'Blood pressure check', 'scheduled', '']
  );

  const rx1 = await db.insert(
    'INSERT INTO prescriptions (workspace_id, rx_number, patient_id, doctor_id, appointment_id, diagnosis, vitals, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'RX-2026-0001', pat1, hcOwnerId, apt1, 'Viral Pyrexia (Mild)', 'BP: 120/78 | Temp: 100.2°F | SpO2: 99%', 'Rest 3 days & hydrate well.', 'dispensed']
  );
  const rx2 = await db.insert(
    'INSERT INTO prescriptions (workspace_id, rx_number, patient_id, doctor_id, appointment_id, diagnosis, vitals, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'RX-2026-0002', pat2, hcOwnerId, null, 'Type 2 Diabetes Maintenance', 'BP: 124/80 | FBS: 118 mg/dL', 'Continue low-GI diet.', 'pending']
  );

  await db.insert(
    'INSERT INTO prescription_items (prescription_id, inventory_id, medicine_name, dosage, frequency, duration, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [rx1, hcMed1, 'Paracetamol 650mg (Strip of 15)', '1 tablet', 'SOS / 8 hourly', '5 days', 1]
  );
  await db.insert(
    'INSERT INTO prescription_items (prescription_id, inventory_id, medicine_name, dosage, frequency, duration, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [rx1, hcMed4, 'Vitamin D3 60K IU (Pack of 4)', '1 capsule', 'Once weekly', '4 weeks', 1]
  );
  await db.insert(
    'INSERT INTO prescription_items (prescription_id, inventory_id, medicine_name, dosage, frequency, duration, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [rx2, hcMed3, 'Metformin 500mg SR (Strip of 15)', '1 tablet', 'Twice daily after meals', '30 days', 4]
  );

  const hcInv1 = await db.insert(
    'INSERT INTO invoices (workspace_id, invoice_number, invoice_type, patient_id, customer_name, customer_phone, customer_gstin, prescription_id, subtotal, tax_total, discount, grand_total, paid_amount, payment_method, status, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'CLN-2026-0001', 'clinic', pat1, 'Vikram Deshmukh', '+91 98111 22334', '', rx1, 670, 20.4, 0, 690.4, 690.4, 'UPI', 'paid', 'OPD Consultation + Pharmacy Rx', hcStaffId, `${fmtDate(today)} 10:25:00`]
  );
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hcInv1, null, 'OPD Consultation — Dr. Priya Sharma', '999312', 1, 500, 0, 0, 500]);
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hcInv1, hcMed1, 'Paracetamol 650mg (Strip of 15)', '300490', 1, 35, 12, 4.2, 39.2]);
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hcInv1, hcMed4, 'Vitamin D3 60K IU (Pack of 4)', '300450', 1, 135, 12, 16.2, 151.2]);

  const hcInv2 = await db.insert(
    'INSERT INTO invoices (workspace_id, invoice_number, invoice_type, patient_id, customer_name, customer_phone, customer_gstin, prescription_id, subtotal, tax_total, discount, grand_total, paid_amount, payment_method, status, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [hcWsId, 'CLN-2026-0002', 'clinic', pat3, 'Rajesh Khanna', '+91 98333 44556', '', null, 899, 47.88, 0, 946.88, 946.88, 'Card', 'paid', 'OPD Consultation + Masks', hcStaffId, `${addDays(-1)} 13:15:00`]
  );
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hcInv2, null, 'OPD Consultation — Dr. Rohan Nair', '999312', 1, 500, 0, 0, 500]);
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [hcInv2, hcMed5, 'N95 Surgical Masks (Box of 20)', '630790', 1, 399, 12, 47.88, 446.88]);

  const bizSup1 = await db.insert(
    'INSERT INTO suppliers (workspace_id, name, contact_person, phone, email, gstin, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'Bharat Electronics Wholesale', 'Ramesh Gupta', '+91 99100 44556', 'sales@bharatelec.in', '27AABCB1234M1Z1', 'Lamington Road, Mumbai']
  );
  const bizSup2 = await db.insert(
    'INSERT INTO suppliers (workspace_id, name, contact_person, phone, email, gstin, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'FreshHarvest FMCG Distributors', 'Deepak Joshi', '+91 99200 77889', 'orders@freshharvest.in', '29AABCF5678P1Z4', 'Yeshwanthpur Market, Bengaluru']
  );

  const bInv1 = await db.insert('INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [bizWsId, 'ELC-101', 'Wireless Bluetooth Earbuds Pro', 'Electronics', 'Piece', 'BT-2026', '', 850, 1499, 18, 42, 10, bizSup1]);
  const bInv2 = await db.insert('INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [bizWsId, 'ELC-102', '65W GaN Fast Charger USB-C', 'Electronics', 'Piece', 'GAN-65', '', 620, 1199, 18, 8, 15, bizSup1]);
  const bInv3 = await db.insert('INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [bizWsId, 'FMC-201', 'Premium Basmati Rice (5kg Pack)', 'Groceries', 'Bag', 'BAS-26A', addDays(240), 480, 650, 5, 95, 25, bizSup2]);
  const bInv4 = await db.insert('INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [bizWsId, 'FMC-202', 'Cold-Pressed Olive Oil (1L)', 'Groceries', 'Bottle', 'OLV-26B', addDays(20), 690, 999, 12, 12, 18, bizSup2]);
  await db.insert('INSERT INTO inventory (workspace_id, sku, name, category, unit, batch_number, expiry_date, cost_price, selling_price, gst_rate, quantity, reorder_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [bizWsId, 'APP-301', 'Cotton Polo T-Shirt (Assorted)', 'Apparel', 'Piece', 'POL-26', '', 290, 599, 12, 65, 20, bizSup2]);

  const bPo1 = await db.insert(
    "INSERT INTO purchase_orders (workspace_id, po_number, supplier_id, order_date, expected_date, status, subtotal, tax_total, grand_total, notes) VALUES (?, ?, ?, ?, ?, 'ordered', ?, ?, ?, ?)",
    [bizWsId, 'PO-2026-0001', bizSup1, addDays(-3), addDays(2), 18600, 3348, 21948, 'Restock 65W chargers before weekend sale']
  );
  await db.insert(
    'INSERT INTO purchase_order_items (po_id, inventory_id, item_name, quantity, unit_cost, gst_rate, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [bPo1, bInv2, '65W GaN Fast Charger USB-C', 30, 620, 18, 21948]
  );

  const bInvDoc1 = await db.insert(
    'INSERT INTO invoices (workspace_id, invoice_number, invoice_type, patient_id, customer_name, customer_phone, customer_gstin, prescription_id, subtotal, tax_total, discount, grand_total, paid_amount, payment_method, status, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'INV-2026-0001', 'business', null, 'TechZone Corporate Buyers', '+91 97400 88112', '29AABCT9090R1Z7', null, 5396, 971.28, 150, 6217.28, 6217.28, 'Bank Transfer', 'paid', 'Bulk electronics retail order', bizOwnerId, `${fmtDate(today)} 11:10:00`]
  );
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [bInvDoc1, bInv1, 'Wireless Bluetooth Earbuds Pro', '851830', 2, 1499, 18, 539.64, 3537.64]);
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [bInvDoc1, bInv2, '65W GaN Fast Charger USB-C', '850440', 2, 1199, 18, 431.64, 2829.64]);

  const bInvDoc2 = await db.insert(
    'INSERT INTO invoices (workspace_id, invoice_number, invoice_type, patient_id, customer_name, customer_phone, customer_gstin, prescription_id, subtotal, tax_total, discount, grand_total, paid_amount, payment_method, status, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [bizWsId, 'INV-2026-0002', 'business', null, 'Walk-in Retail Customer', '+91 96111 77889', '', null, 2299, 184.88, 0, 2483.88, 2483.88, 'UPI', 'paid', 'Counter POS slip', bizStaffId, `${addDays(-1)} 16:40:00`]
  );
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [bInvDoc2, bInv3, 'Premium Basmati Rice (5kg Pack)', '100630', 2, 650, 5, 65, 1365]);
  await db.insert('INSERT INTO invoice_items (invoice_id, inventory_id, description, hsn_code, quantity, unit_price, gst_rate, tax_amount, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [bInvDoc2, bInv4, 'Cold-Pressed Olive Oil (1L)', '150910', 1, 999, 12, 119.88, 1118.88]);
}

export async function nextCode(table, prefix, workspaceId = null) {
  const row = workspaceId
    ? await db.get(`SELECT COUNT(*) as c FROM ${table} WHERE workspace_id = ?`, [workspaceId])
    : await db.get(`SELECT COUNT(*) as c FROM ${table}`);
  const nextNum = Number(row?.c || 0) + 1;
  return `${prefix}-${String(nextNum).padStart(4, '0')}`;
}
