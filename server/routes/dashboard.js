import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireWorkspace } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace);

router.get('/', async (req, res) => {
  const wsId = req.workspaceId;
  const today = new Date().toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [
    totalPatientsRow,
    todayAptRow,
    pendingRxRow,
    revenueRow,
    inventoryStats,
    lowStockItems,
    expiringItems,
    upcomingAppointments,
    recentInvoices,
    revByDayRows,
    rawStockByCat,
    openPoRow,
  ] = await Promise.all([
    db.get('SELECT COUNT(*) as c FROM patients WHERE workspace_id = ?', [wsId]),
    db.get(
      "SELECT COUNT(*) as c FROM appointments WHERE workspace_id = ? AND appointment_date = ? AND status != 'cancelled'",
      [wsId, today]
    ),
    db.get("SELECT COUNT(*) as c FROM prescriptions WHERE workspace_id = ? AND status = 'pending'", [wsId]),
    db.get(
      'SELECT COALESCE(SUM(grand_total), 0) as total, COALESCE(SUM(paid_amount), 0) as collected, COUNT(*) as invoice_count FROM invoices WHERE workspace_id = ?',
      [wsId]
    ),
    db.get(
      `SELECT
        COUNT(*) as total_skus,
        COALESCE(SUM(quantity), 0) as total_units,
        COALESCE(SUM(quantity * cost_price), 0) as stock_cost_value,
        COALESCE(SUM(quantity * selling_price), 0) as stock_retail_value
       FROM inventory
       WHERE workspace_id = ?`,
      [wsId]
    ),
    db.all(
      'SELECT id, sku, name, category, quantity, reorder_level, unit FROM inventory WHERE workspace_id = ? AND quantity <= reorder_level ORDER BY quantity ASC LIMIT 10',
      [wsId]
    ),
    db.all(
      `SELECT id, sku, name, batch_number, expiry_date, quantity, unit
       FROM inventory
       WHERE workspace_id = ? AND expiry_date != '' AND expiry_date <= ? AND quantity > 0
       ORDER BY expiry_date ASC
       LIMIT 10`,
      [wsId, in30Days]
    ),
    req.workspace.category === 'healthcare'
      ? db.all(
          `SELECT a.*, p.name as patient_name, p.patient_code, u.name as doctor_name
           FROM appointments a
           JOIN patients p ON p.id = a.patient_id
           JOIN users u ON u.id = a.doctor_id
           WHERE a.workspace_id = ? AND a.appointment_date >= ? AND a.status != 'cancelled'
           ORDER BY a.appointment_date ASC, a.appointment_time ASC
           LIMIT 6`,
          [wsId, today]
        )
      : Promise.resolve([]),
    db.all(
      'SELECT id, invoice_number, customer_name, grand_total, status, created_at FROM invoices WHERE workspace_id = ? ORDER BY id DESC LIMIT 6',
      [wsId]
    ),
    db.all(
      `SELECT substr(created_at, 1, 10) as day, COALESCE(SUM(grand_total), 0) as s
       FROM invoices
       WHERE workspace_id = ? AND substr(created_at, 1, 10) >= ?
       GROUP BY substr(created_at, 1, 10)`,
      [wsId, sevenDaysAgo]
    ),
    db.all(
      `SELECT category, COUNT(*) as items, COALESCE(SUM(quantity), 0) as units, COALESCE(SUM(quantity * selling_price), 0) as value
       FROM inventory
       WHERE workspace_id = ?
       GROUP BY category`,
      [wsId]
    ),
    db.get("SELECT COUNT(*) as c FROM purchase_orders WHERE workspace_id = ? AND status = 'ordered'", [wsId]),
  ]);

  const revMap = new Map(revByDayRows.map((r) => [r.day, Number(r.s || 0)]));
  const revenueByDay = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    revenueByDay.push({
      date: d.slice(5),
      revenue: Number((revMap.get(d) || 0).toFixed(2)),
    });
  }

  const stockByCategory = rawStockByCat.map((c) => ({
    category: c.category,
    items: Number(c.items),
    units: Number(c.units),
    value: Number(c.value),
  }));

  const totalRev = Number(revenueRow?.total || 0);
  const collectedRev = Number(revenueRow?.collected || 0);

  res.json({
    workspace: req.workspace,
    kpis: {
      totalPatients: Number(totalPatientsRow?.c || 0),
      todayAppointments: Number(todayAptRow?.c || 0),
      pendingPrescriptions: Number(pendingRxRow?.c || 0),
      invoiceCount: Number(revenueRow?.invoice_count || 0),
      totalRevenue: Number(totalRev.toFixed(2)),
      collectedRevenue: Number(collectedRev.toFixed(2)),
      outstandingReceivables: Number((totalRev - collectedRev).toFixed(2)),
      totalSkus: Number(inventoryStats?.total_skus || 0),
      totalUnits: Number(inventoryStats?.total_units || 0),
      stockCostValue: Number(Number(inventoryStats?.stock_cost_value || 0).toFixed(2)),
      stockRetailValue: Number(Number(inventoryStats?.stock_retail_value || 0).toFixed(2)),
      lowStockCount: lowStockItems.length,
      expiringCount: expiringItems.length,
      openPOs: Number(openPoRow?.c || 0),
    },
    lowStockItems,
    expiringItems,
    upcomingAppointments,
    recentInvoices,
    revenueByDay,
    stockByCategory,
  });
});

export default router;
