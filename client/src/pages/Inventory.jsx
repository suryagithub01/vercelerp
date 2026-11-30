import React, { useEffect, useState } from 'react';
import { Plus, Search, ArrowUpDown, Pencil, Trash2, History, Package, X } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';

const HC_CATEGORIES = ['All', 'Medicine', 'Medical Supply', 'Equipment'];
const BIZ_CATEGORIES = ['All', 'Electronics', 'Groceries', 'Apparel', 'Retail Goods'];

const EMPTY_ITEM = {
  sku: '',
  barcode: '',
  name: '',
  category: '',
  unit: 'Unit',
  batch_number: '',
  expiry_date: '',
  cost_price: 0,
  selling_price: 0,
  gst_rate: 12,
  quantity: 0,
  reorder_level: 15,
  supplier_id: '',
};

export default function Inventory() {
  const { workspace, setWorkspace, settings } = useAuth();
  const isHc = workspace?.category === 'healthcare';
  const customCats = workspace?.custom_categories?.length
    ? workspace.custom_categories
    : isHc
    ? HC_CATEGORIES.slice(1)
    : BIZ_CATEGORIES.slice(1);
  const customUnits = workspace?.custom_units?.length
    ? workspace.custom_units
    : isHc
    ? ['Strip', 'Bottle', 'Box', 'Pack', 'Unit']
    : ['Piece', 'Box', 'Pack', 'Kg', 'Litre', 'Carton'];
  const CATEGORIES = ['All', ...customCats];
  const cur = settings.currency_symbol || '₹';

  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const handleAddCategory = async (e) => {
    e.preventDefault();
    const val = newCatName.trim();
    if (!val || customCats.includes(val)) return;
    const updated = await api('/settings/categories', {
      method: 'PUT',
      body: { custom_categories: [...customCats, val] },
    });
    setWorkspace(updated);
    setNewCatName('');
    setAddingCat(false);
  };

  const handleDeleteCategory = async (cat) => {
    if (customCats.length <= 1) return alert('At least one category must remain.');
    if (!window.confirm(`Remove category "${cat}"?`)) return;
    const next = customCats.filter((c) => c !== cat);
    const updated = await api('/settings/categories', {
      method: 'PUT',
      body: { custom_categories: next },
    });
    setWorkspace(updated);
    if (category === cat) {
      setCategory('All');
      load(search, 'All', alertFilter);
    }
  };

  const [tab, setTab] = useState('stock');
  const [items, setItems] = useState(() => getCachedApi('/inventory?') || []);
  const [movements, setMovements] = useState(() => getCachedApi('/inventory/movements') || []);
  const [suppliers, setSuppliers] = useState(() => getCachedApi('/procurement/suppliers') || []);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [alertFilter, setAlertFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);

  const [adjustItem, setAdjustItem] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ change_qty: 10, reason: 'Stock recount / restock' });
  const [error, setError] = useState('');

  const load = async (q = search, cat = category, al = alertFilter) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (cat && cat !== 'All') params.set('category', cat);
    if (al) params.set('alert', al);

    const [inv, moves, sups] = await Promise.all([
      api(`/inventory?${params.toString()}`),
      api('/inventory/movements'),
      api('/procurement/suppliers'),
    ]);
    setItems(inv);
    setMovements(moves);
    setSuppliers(sups);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_ITEM, category: customCats[0] || 'General', unit: customUnits[0] || 'Piece' });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      batch_number: item.batch_number || '',
      expiry_date: item.expiry_date || '',
      cost_price: item.cost_price,
      selling_price: item.selling_price,
      gst_rate: item.gst_rate,
      quantity: item.quantity,
      reorder_level: item.reorder_level,
      supplier_id: item.supplier_id ? String(item.supplier_id) : '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api(`/inventory/${editing.id}`, { method: 'PUT', body: form });
      } else {
        await api('/inventory', { method: 'POST', body: form });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAdjust = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api(`/inventory/${adjustItem.id}/adjust`, { method: 'POST', body: adjustForm });
      setAdjustItem(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this inventory SKU?')) return;
    await api(`/inventory/${id}`, { method: 'DELETE' });
    await load();
  };

  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isHc ? 'Pharmacy Stock & Inventory' : 'Products & Stock Inventory'}
          </h1>
          <p className="text-sm text-slate-500">
            {isHc
              ? 'Manage medicines, surgical supplies, batch numbers, expiry & GST rates'
              : 'Manage retail & wholesale products, SKUs, custom categories, pricing & GST rates'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab(tab === 'stock' ? 'ledger' : 'stock')}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            {tab === 'stock' ? <History className="w-4 h-4" /> : <Package className="w-4 h-4" />}
            {tab === 'stock' ? 'Stock Ledger' : 'Inventory List'}
          </button>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Stock Item
          </button>
        </div>
      </div>

      {tab === 'stock' ? (
        <>
          {/* Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  load(e.target.value, category, alertFilter);
                }}
                placeholder="Search SKU, product name, or batch..."
                className="flex-1 text-sm focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((c) => (
                <span
                  key={c}
                  className={`inline-flex items-center gap-1 rounded-lg text-xs font-semibold ${
                    category === c ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <button
                    onClick={() => {
                      setCategory(c);
                      load(search, c, alertFilter);
                    }}
                    className="pl-3 pr-2 py-1.5 cursor-pointer"
                  >
                    {c}
                  </button>
                  {c !== 'All' && (
                    <button
                      onClick={() => handleDeleteCategory(c)}
                      className={`pr-2 py-1.5 cursor-pointer ${
                        category === c ? 'text-slate-300 hover:text-rose-300' : 'text-slate-400 hover:text-rose-600'
                      }`}
                      title={`Delete "${c}" category`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              {addingCat ? (
                <form onSubmit={handleAddCategory} className="inline-flex items-center gap-1">
                  <input
                    autoFocus
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name"
                    className="px-2.5 py-1 rounded-lg border border-indigo-400 text-xs w-32 focus:outline-none"
                  />
                  <button type="submit" className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                    Save
                  </button>
                  <button type="button" onClick={() => setAddingCat(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => setAddingCat(true)}
                  className="px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 hover:border-indigo-400 text-slate-600 hover:text-indigo-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Category
                </button>
              )}
              <button
                onClick={() => {
                  const next = alertFilter === 'low' ? '' : 'low';
                  setAlertFilter(next);
                  load(search, category, next);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  alertFilter === 'low' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                Low Stock
              </button>
              <button
                onClick={() => {
                  const next = alertFilter === 'expiring' ? '' : 'expiring';
                  setAlertFilter(next);
                  load(search, category, next);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  alertFilter === 'expiring' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                Expiring Soon
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Item / SKU</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Batch & Expiry</th>
                    <th className="px-4 py-3 text-right">Cost / Sell</th>
                    <th className="px-4 py-3 text-right">GST</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const isLow = item.quantity <= item.reorder_level;
                    const isExpiring = item.expiry_date && item.expiry_date <= in30Days;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-xs font-mono text-slate-400">
                            {item.sku} {item.barcode ? `• EAN: ${item.barcode}` : ''} {item.supplier_name ? `• ${item.supplier_name}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700">
                            {item.category}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="text-slate-700 font-mono">{item.batch_number || '—'}</div>
                          {item.expiry_date && (
                            <div className={isExpiring ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                              Exp: {item.expiry_date}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {cur}
                            {Number(item.selling_price).toFixed(2)}
                          </div>
                          <div className="text-xs text-slate-400">
                            Cost: {cur}
                            {Number(item.cost_price).toFixed(2)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-slate-600">{item.gst_rate}%</td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                              isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {item.quantity} {item.unit}
                          </span>
                          <div className="text-[11px] text-slate-400 mt-0.5">Min: {item.reorder_level}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                setError('');
                                setAdjustItem(item);
                                setAdjustForm({ change_qty: 10, reason: 'Manual stock adjustment' });
                              }}
                              className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Adjust Stock"
                            >
                              <ArrowUpDown className="w-3.5 h-3.5" /> Adjust
                            </button>
                            <button
                              onClick={() => openEdit(item)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                        No inventory items match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-800">
            Recent Stock Movement Ledger (Audit Trail)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3">Change</th>
                  <th className="px-5 py-3">Reason</th>
                  <th className="px-5 py-3">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(m.created_at).toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{m.item_name}</div>
                      <div className="text-xs font-mono text-slate-400">{m.sku}</div>
                    </td>
                    <td className="px-5 py-3 font-bold">
                      <span className={m.change_qty > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                        {m.change_qty > 0 ? `+${m.change_qty}` : m.change_qty}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">{m.reason}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{m.user_name || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit SKU — ${editing.sku}` : 'Add New Stock Item'}>
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">SKU *</label>
            <input
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder={isHc ? 'MED-006' : 'PRD-105'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Barcode / EAN (Scan or type)</label>
            <input
              value={form.barcode || ''}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="e.g. 8901234567890"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              {customCats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {isHc ? 'Medicine / Item Name *' : 'Product Name *'}
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={isHc ? 'e.g. Paracetamol 650mg Strip' : 'e.g. Wireless Mouse / Basmati Rice 5kg'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Unit</label>
            <select
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              {customUnits.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier</label>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="">— None —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Batch Number</label>
            <input
              value={form.batch_number}
              onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
            <input
              type="date"
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cost Price ({cur})</label>
            <input
              type="number"
              step="0.01"
              value={form.cost_price}
              onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Selling Price ({cur})</label>
            <input
              type="number"
              step="0.01"
              value={form.selling_price}
              onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GST Rate (%)</label>
            <input
              type="number"
              step="0.5"
              value={form.gst_rate}
              onChange={(e) => setForm({ ...form, gst_rate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reorder Alert Level</label>
            <input
              type="number"
              value={form.reorder_level}
              onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          {!editing && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Quantity</label>
              <input
                type="number"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
              {editing ? 'Update Item' : 'Add to Inventory'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={adjustItem ? `Adjust Stock — ${adjustItem.name}` : ''}
        subtitle={adjustItem ? `Current stock: ${adjustItem.quantity} ${adjustItem.unit}` : ''}
        maxWidth="max-w-md"
      >
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Quantity Change (use negative number to deduct, e.g. -5)
            </label>
            <input
              type="number"
              required
              value={adjustForm.change_qty}
              onChange={(e) => setAdjustForm({ ...adjustForm, change_qty: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason *</label>
            <input
              required
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustItem(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer">
              Apply Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
