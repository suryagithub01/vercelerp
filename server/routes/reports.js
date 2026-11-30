import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireWorkspace } from '../auth.js';

const router = Router();
router.use(requireAuth, requireWorkspace);

router.get('/overview', async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const from = (req.query.from || firstOfMonth).slice(0, 10);
  const to = (req.query.to || today).slice(0, 10);
  const toEnd = `${to} 23:59:59`;

  const [invoices, invoiceItems, inventory, purchaseOrders] = await Promise.all([
    db.all(
      `SELECT inv.*, p.patient_code
       FROM invoices inv
       LEFT JOIN patients p ON p.id = inv.patient_id
       WHERE inv.workspace_id = ? AND inv.created_at >= ? AND inv.created_at <= ?
       ORDER BY inv.id DESC`,
      [req.workspaceId, from, toEnd]
    ),
    db.all(
      `SELECT ii.*, inv.invoice_number, inv.created_at as invoice_date, inv.customer_name, inv.customer_gstin, inv.return_status,
              i.cost_price
       FROM invoice_items ii
       JOIN invoices inv ON inv.id = ii.invoice_id
       LEFT JOIN inventory i ON i.id = ii.inventory_id
       WHERE inv.workspace_id = ? AND inv.created_at >= ? AND inv.created_at <= ?`,
      [req.workspaceId, from, toEnd]
    ),
    db.all(
      `SELECT i.*, s.name as supplier_name
       FROM inventory i
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE i.workspace_id = ?
       ORDER BY i.name ASC`,
      [req.workspaceId]
    ),
    db.all(
      `SELECT po.*, s.name as supplier_name, s.gstin as supplier_gstin
       FROM purchase_orders po
       LEFT JOIN suppliers s ON s.id = po.supplier_id
       WHERE po.workspace_id = ? AND po.order_date >= ? AND po.order_date <= ?
       ORDER BY po.id DESC`,
      [req.workspaceId, from, to]
    ),
  ]);

  let totalSales = 0;
  let totalCollected = 0;
  let totalDue = 0;
  let totalReturns = 0;
  let totalTax = 0;
  let totalDiscount = 0;
  const paymentBreakdown = {};

  const gstr1Invoices = [];
  for (const inv of invoices) {
    const gross = Number(inv.grand_total || 0);
    const returned = Number(inv.returned_amount || 0);
    const net = Math.max(0, gross - returned);
    const paid = Number(inv.paid_amount || 0);
    const due = Math.max(0, net - paid);
    const tax = inv.return_status === 'full' ? 0 : Number(inv.tax_total || 0);
    const sub = inv.return_status === 'full' ? 0 : Number(inv.subtotal || 0);

    totalSales += net;
    totalCollected += paid;
    totalDue += due;
    totalReturns += returned;
    totalTax += tax;
    totalDiscount += Number(inv.discount || 0);

    const mode = inv.payment_method || 'Other';
    paymentBreakdown[mode] = Number(((paymentBreakdown[mode] || 0) + paid).toFixed(2));

    if (inv.return_status !== 'full') {
      gstr1Invoices.push({
        invoice_number: inv.invoice_number,
        invoice_date: String(inv.created_at || '').slice(0, 10),
        customer_name: inv.customer_name,
        customer_gstin: inv.customer_gstin || 'Unregistered (B2C)',
        taxable_value: Number(sub.toFixed(2)),
        cgst: Number((tax / 2).toFixed(2)),
        sgst: Number((tax / 2).toFixed(2)),
        total_gst: Number(tax.toFixed(2)),
        invoice_value: Number(net.toFixed(2)),
        status: inv.status,
      });
    }
  }

  // HSN-wise GST summary + estimated cost of goods sold
  const hsnMap = new Map();
  let estimatedCogs = 0;
  for (const line of invoiceItems) {
    if (line.return_status === 'full') continue;
    const qty = Number(line.quantity || 0);
    const base = Number((qty * Number(line.unit_price || 0)).toFixed(2));
    const tax = Number(line.tax_amount || 0);
    const rate = Number(line.gst_rate || 0);
    const hsn = (line.hsn_code || 'N/A').trim() || 'N/A';
    estimatedCogs += qty * Number(line.cost_price || 0);

    const key = `${hsn}::${rate}`;
    if (!hsnMap.has(key)) {
      hsnMap.set(key, {
        hsn_code: hsn,
        gst_rate: rate,
        qty: 0,
        taxable_value: 0,
        cgst: 0,
        sgst: 0,
        total_gst: 0,
        total_value: 0,
      });
    }
    const row = hsnMap.get(key);
    row.qty += qty;
    row.taxable_value = Number((row.taxable_value + base).toFixed(2));
    row.cgst = Number((row.cgst + tax / 2).toFixed(2));
    row.sgst = Number((row.sgst + tax / 2).toFixed(2));
    row.total_gst = Number((row.total_gst + tax).toFixed(2));
    row.total_value = Number((row.total_value + base + tax).toFixed(2));
  }

  // Stock valuation, low stock & expiring within 60 days
  const in60Days = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  let totalUnits = 0;
  let costValuation = 0;
  let retailValuation = 0;
  const lowStock = [];
  const expiringSoon = [];

  for (const item of inventory) {
    const qty = Number(item.quantity || 0);
    totalUnits += qty;
    costValuation += qty * Number(item.cost_price || 0);
    retailValuation += qty * Number(item.selling_price || 0);
    if (qty <= Number(item.reorder_level || 0)) {
      lowStock.push(item);
    }
    if (item.expiry_date && item.expiry_date <= in60Days) {
      expiringSoon.push(item);
    }
  }

  const purchaseTotal = purchaseOrders.reduce((s, po) => s + Number(po.grand_total || 0), 0);
  const netSalesExclTax = Math.max(0, totalSales - totalTax);
  const estimatedProfit = Number((netSalesExclTax - estimatedCogs).toFixed(2));

  res.json({
    range: { from, to },
    summary: {
      total_sales: Number(totalSales.toFixed(2)),
      total_collected: Number(totalCollected.toFixed(2)),
      total_due: Number(totalDue.toFixed(2)),
      total_returns: Number(totalReturns.toFixed(2)),
      total_tax: Number(totalTax.toFixed(2)),
      cgst: Number((totalTax / 2).toFixed(2)),
      sgst: Number((totalTax / 2).toFixed(2)),
      total_discount: Number(totalDiscount.toFixed(2)),
      invoice_count: invoices.length,
      purchase_total: Number(purchaseTotal.toFixed(2)),
      purchase_count: purchaseOrders.length,
      estimated_cogs: Number(estimatedCogs.toFixed(2)),
      estimated_profit: estimatedProfit,
      payment_breakdown: paymentBreakdown,
    },
    gst_by_hsn: [...hsnMap.values()].sort((a, b) => b.total_value - a.total_value),
    gstr1_invoices: gstr1Invoices,
    stock_report: {
      total_skus: inventory.length,
      total_units: totalUnits,
      cost_valuation: Number(costValuation.toFixed(2)),
      retail_valuation: Number(retailValuation.toFixed(2)),
      low_stock: lowStock,
      expiring_soon: expiringSoon,
    },
    purchases: purchaseOrders,
  });
});

export default router;
