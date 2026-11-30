import React, { useEffect, useState } from 'react';
import { Plus, PackageCheck, XCircle, Building2, Trash2, MessageCircle, Pencil } from 'lucide-react';
import { api, getCachedApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import { openWhatsApp, buildPurchaseOrderMessage } from '../utils/whatsapp.js';

export default function Suppliers() {
  const { workspace, settings } = useAuth();
  const canWhatsApp = workspace?.features?.whatsapp_alerts !== false;
  const cur = settings.currency_symbol || '₹';

  const [tab, setTab] = useState('pos');
  const [suppliers, setSuppliers] = useState(() => getCachedApi('/procurement/suppliers') || []);
  const [pos, setPos] = useState(() => getCachedApi('/procurement/purchase-orders') || []);
  const [inventory, setInventory] = useState(() => getCachedApi('/inventory') || getCachedApi('/inventory?') || []);

  const [supModal, setSupModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supForm, setSupForm] = useState({ name: '', contact_person: '', phone: '', email: '', gstin: '', address: '' });

  const [poModal, setPoModal] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier_id: '',
    expected_date: '',
    notes: '',
    items: [{ inventory_id: '', quantity: 20, unit_cost: 0, gst_rate: 12 }],
  });
  const [error, setError] = useState('');

  const load = async () => {
    const [s, p, inv] = await Promise.all([
      api('/procurement/suppliers'),
      api('/procurement/purchase-orders'),
      api('/inventory'),
    ]);
    setSuppliers(s);
    setPos(p);
    setInventory(inv);
    setPoForm((f) => ({
      ...f,
      supplier_id: f.supplier_id || (s[0] ? String(s[0].id) : ''),
      items: f.items.map((it) =>
        it.inventory_id || !inv[0]
          ? it
          : { inventory_id: String(inv[0].id), quantity: 20, unit_cost: inv[0].cost_price, gst_rate: inv[0].gst_rate }
      ),
    }));
  };

  useEffect(() => {
    load();
  }, []);

  const saveSupplier = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editingSupplier) {
        await api(`/procurement/suppliers/${editingSupplier.id}`, { method: 'PUT', body: supForm });
      } else {
        await api('/procurement/suppliers', { method: 'POST', body: supForm });
      }
      setSupModal(false);
      setEditingSupplier(null);
      setSupForm({ name: '', contact_person: '', phone: '', email: '', gstin: '', address: '' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const openEditSupplier = (s) => {
    setError('');
    setEditingSupplier(s);
    setSupForm({
      name: s.name || '',
      contact_person: s.contact_person || '',
      phone: s.phone || '',
      email: s.email || '',
      gstin: s.gstin || '',
      address: s.address || '',
    });
    setSupModal(true);
  };

  const createPo = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/procurement/purchase-orders', { method: 'POST', body: poForm });
      setPoModal(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const receivePo = async (po) => {
    if (!window.confirm(`Mark ${po.po_number} as Received and add all ordered quantities to live inventory?`)) return;
    await api(`/procurement/purchase-orders/${po.id}/receive`, { method: 'POST' });
    await load();
  };

  const cancelPo = async (po) => {
    if (!window.confirm(`Cancel purchase order ${po.po_number}?`)) return;
    await api(`/procurement/purchase-orders/${po.id}/cancel`, { method: 'POST' });
    await load();
  };

  const updatePoItem = (idx, patch) => {
    setPoForm((f) => {
      const next = [...f.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...f, items: next };
    });
  };

  const deleteSupplier = async (s) => {
    if (!window.confirm(`Delete supplier "${s.name}"?`)) return;
    await api(`/procurement/suppliers/${s.id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suppliers & Purchase Orders</h1>
          <p className="text-sm text-slate-500">Order restocks from vendors and receive shipments directly into inventory</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setError('');
              setEditingSupplier(null);
              setSupForm({ name: '', contact_person: '', phone: '', email: '', gstin: '', address: '' });
              setSupModal(true);
            }}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Building2 className="w-4 h-4" /> Add Supplier
          </button>
          <button
            onClick={() => {
              setError('');
              setPoModal(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Purchase Order
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab('pos')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
            tab === 'pos' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Purchase Orders ({pos.length})
        </button>
        <button
          onClick={() => setTab('suppliers')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
            tab === 'suppliers' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Suppliers ({suppliers.length})
        </button>
      </div>

      {tab === 'pos' ? (
        <div className="space-y-4">
          {pos.map((po) => (
            <div key={po.id} className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-3 mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100">{po.po_number}</span>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        po.status === 'received'
                          ? 'bg-emerald-100 text-emerald-700'
                          : po.status === 'cancelled'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {po.status}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 mt-1.5">{po.supplier_name}</h3>
                  <div className="text-xs text-slate-500">
                    Ordered: {po.order_date} {po.expected_date ? `• Expected: ${po.expected_date}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-slate-900">
                    {cur}
                    {Number(po.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-slate-400">
                    Incl. GST {cur}
                    {Number(po.tax_total).toFixed(2)}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                    {canWhatsApp && (
                      <button
                        onClick={() => openWhatsApp(po.supplier_phone, buildPurchaseOrderMessage(po, settings))}
                        className="px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        title="Send PO Order List directly to Supplier on WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp PO
                      </button>
                    )}
                    {po.status === 'ordered' && (
                      <>
                        <button
                          onClick={() => receivePo(po)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5" /> Receive Stock
                        </button>
                        <button
                          onClick={() => cancelPo(po)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Cancel PO"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(po.items || []).map((item) => (
                  <div key={item.id} className="p-2.5 rounded-xl bg-slate-50 text-xs flex justify-between">
                    <span className="font-medium text-slate-800 truncate pr-2">{item.item_name}</span>
                    <span className="text-slate-500 shrink-0">
                      {item.quantity} × {cur}
                      {item.unit_cost}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map((s) => (
            <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Contact: {s.contact_person || '—'}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditSupplier(s)}
                    className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                    title="Edit Supplier"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteSupplier(s)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                    title="Delete Supplier"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 space-y-1 text-xs text-slate-600">
                <div>Phone: {s.phone || '—'}</div>
                <div>Email: {s.email || '—'}</div>
                <div>GSTIN: <span className="font-mono font-semibold">{s.gstin || '—'}</span></div>
                <div className="text-slate-400">{s.address}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Supplier Modal */}
      <Modal
        open={supModal}
        onClose={() => {
          setSupModal(false);
          setEditingSupplier(null);
        }}
        title={editingSupplier ? `Edit Supplier — ${editingSupplier.name}` : 'Add New Supplier'}
      >
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={saveSupplier} className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name *</label>
            <input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Person</label>
            <input value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
            <input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN</label>
            <input value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
            <input value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setSupModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer">Save Supplier</button>
          </div>
        </form>
      </Modal>

      {/* PO Modal */}
      <Modal open={poModal} onClose={() => setPoModal(false)} title="Create Purchase Order" maxWidth="max-w-3xl">
        {error && <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
        <form onSubmit={createPo} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier *</label>
              <select required value={poForm.supplier_id} onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Delivery Date</label>
              <input type="date" value={poForm.expected_date} onChange={(e) => setPoForm({ ...poForm, expected_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  setPoForm((f) => ({
                    ...f,
                    items: [...f.items, { inventory_id: inventory[0] ? String(inventory[0].id) : '', quantity: 10, unit_cost: inventory[0]?.cost_price || 0, gst_rate: inventory[0]?.gst_rate || 12 }],
                  }))
                }
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                + Add Line
              </button>
            </div>
            {poForm.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div className="col-span-6">
                  <select
                    value={item.inventory_id}
                    onChange={(e) => {
                      const inv = inventory.find((i) => String(i.id) === e.target.value);
                      updatePoItem(idx, {
                        inventory_id: e.target.value,
                        unit_cost: inv ? inv.cost_price : item.unit_cost,
                        gst_rate: inv ? inv.gst_rate : item.gst_rate,
                      });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {inventory.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.name} (Stock: {inv.quantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <input type="number" min="1" value={item.quantity} onChange={(e) => updatePoItem(idx, { quantity: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" placeholder="Qty" />
                </div>
                <div className="col-span-3">
                  <input type="number" step="0.01" value={item.unit_cost} onChange={(e) => updatePoItem(idx, { unit_cost: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" placeholder="Cost" />
                </div>
                <div className="col-span-1 text-right">
                  {poForm.items.length > 1 && (
                    <button type="button" onClick={() => setPoForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))} className="text-rose-500 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPoModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer">Create PO</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
