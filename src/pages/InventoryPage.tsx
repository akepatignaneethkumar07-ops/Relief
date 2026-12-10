import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { InventoryItem, ItemCategory, OpsSnapshot, Supplier, SupplierStatus, UserRole } from '../../shared/types.ts';
import { PageBanner } from '../components/PageBanner.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatSimTime } from '../lib/format.ts';

interface InventoryPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  onUpdateSupplier: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onCreateInventory: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateInventory: (id: string, payload: Record<string, unknown>) => Promise<void>;
}

const CATEGORIES: ItemCategory[] = ['Water', 'Food', 'Medical', 'Shelter', 'Hygiene', 'Other'];

export const InventoryPage: React.FC<InventoryPageProps> = ({
  snapshot,
  role,
  onUpdateSupplier,
  onCreateInventory,
  onUpdateInventory,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'All' | ItemCategory>('All');
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [editQty, setEditQty] = useState('0');
  const [editThreshold, setEditThreshold] = useState('50');
  const [editExpiry, setEditExpiry] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [addingStock, setAddingStock] = useState(false);
  const [newSupId, setNewSupId] = useState(snapshot.suppliers[0]?.id ?? 'SUP-01');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ItemCategory>('Water');
  const [newQty, setNewQty] = useState('100');
  const [newUnit, setNewUnit] = useState('cases');
  const [newThreshold, setNewThreshold] = useState('50');
  const [newExpiry, setNewExpiry] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const filteredInventory = snapshot.inventory.filter(
    (item) => categoryFilter === 'All' || item.category === categoryFilter
  );

  const openEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setEditQty(String(item.available_quantity));
    setEditThreshold(String(item.low_stock_threshold));
    setEditExpiry(item.expiry_date ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const qty = Number(editQty);
    if (!Number.isFinite(qty) || qty < 0) {
      setEditError('Inventory quantity cannot be negative.');
      return;
    }
    if (qty < editingItem.reserved_quantity) {
      setEditError(`Quantity cannot be lower than reserved stock (${editingItem.reserved_quantity}).`);
      return;
    }
    try {
      await onUpdateInventory(editingItem.id, {
        available_quantity: Math.round(qty),
        low_stock_threshold: Math.max(0, Number(editThreshold)),
        expiry_date: editExpiry.trim() || null,
      });
      setEditingItem(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update inventory.');
    }
  };

  const handleCreateStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const qty = Number(newQty);
    if (!newName.trim() || !newUnit.trim() || !Number.isFinite(qty) || qty < 0) {
      setAddError('Valid item name, unit, and non-negative quantity are required.');
      return;
    }
    try {
      await onCreateInventory({
        supplier_id: newSupId,
        item_name: newName.trim(),
        category: newCategory,
        available_quantity: Math.round(qty),
        unit: newUnit.trim(),
        low_stock_threshold: Math.max(0, Number(newThreshold)),
        expiry_date: newExpiry.trim() || null,
      });
      setAddingStock(false);
      setNewName('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add inventory batch.');
    }
  };

  const handleSupplierStatus = async (sup: Supplier, nextStatus: SupplierStatus) => {
    await onUpdateSupplier(sup.id, { operating_status: nextStatus });
  };

  return (
    <div className="panel-enter space-y-6">
      <PageBanner
        eyebrow="Supply Chain & Stock Reservations"
        title="Suppliers & Inventory"
        meta={`${snapshot.suppliers.length} suppliers · ${snapshot.metrics.low_stock_items} low/expired`}
        subtitle="Monitor unreserved stock availability, approved delivery reservations, expiry dates, and supplier operating readiness."
        actions={
          role === 'Coordinator' ? (
            <button
              type="button"
              onClick={() => {
                setAddingStock(true);
                setAddError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-500 whitespace-nowrap transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Inventory Batch
            </button>
          ) : undefined
        }
      />

      {/* Suppliers Directory */}
      <section className="ops-panel rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Registered Relief Suppliers ({snapshot.suppliers.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold">Zone / Region</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Last Confirmed</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
                {role === 'Coordinator' && <th className="px-4 py-3 font-semibold text-right">Operating State</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {snapshot.suppliers.map((sup) => (
                <tr key={sup.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{sup.name}</div>
                    <div className="font-mono text-slate-500">{sup.id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-900">{sup.zone_name}</div>
                    <div className="text-slate-500">{sup.region}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-900">{sup.contact_name}</div>
                    <div className="font-mono text-slate-500">{sup.contact_details}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={sup.operating_status} />
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatSimTime(sup.last_confirmed_at)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs">{sup.notes}</td>
                  {role === 'Coordinator' && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <select
                        aria-label={`Operating status for ${sup.name}`}
                        value={sup.operating_status}
                        onChange={(e) => handleSupplierStatus(sup, e.target.value as SupplierStatus)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                      >
                        <option value="Operational">Operational</option>
                        <option value="Limited">Limited</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inventory Stock Table */}
      <section className="ops-panel rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Supply Inventory Ledger</h2>
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Item & Category</th>
                <th className="px-4 py-3 font-semibold">Supplier</th>
                <th className="px-4 py-3 font-semibold text-right">Total On Hand</th>
                <th className="px-4 py-3 font-semibold text-right">Reserved</th>
                <th className="px-4 py-3 font-semibold text-right">Unreserved</th>
                <th className="px-4 py-3 font-semibold text-right">Low Threshold</th>
                <th className="px-4 py-3 font-semibold">Expiry Date</th>
                <th className="px-4 py-3 font-semibold">State</th>
                <th className="px-4 py-3 font-semibold">Last Updated</th>
                {role === 'Coordinator' && <th className="px-4 py-3 font-semibold text-right">Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredInventory.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{item.item_name}</div>
                    <div className="text-slate-500">
                      {item.category} · <span className="font-mono">{item.id}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-900">{item.supplier_name}</div>
                    <div className="text-slate-500">{item.supplier_status}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {item.available_quantity} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                    {item.reserved_quantity} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {item.unreserved_quantity} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                    {item.low_stock_threshold}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {item.expiry_date ?? 'No expiry'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={item.stock_state ?? 'Available'} />
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatSimTime(item.last_updated)}
                  </td>
                  {role === 'Coordinator' && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit Stock
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Stock Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Adjust Stock — {editingItem.item_name}
              </h3>
              <button type="button" onClick={() => setEditingItem(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4 px-5 py-4">
              {editError && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                  {editError}
                </div>
              )}
              <div className="text-xs text-slate-600">
                Supplier: <strong>{editingItem.supplier_name}</strong> · Currently reserved:{' '}
                <strong className="font-mono">{editingItem.reserved_quantity} {editingItem.unit}</strong>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Total Available Quantity ({editingItem.unit})</label>
                <input
                  type="number"
                  min={editingItem.reserved_quantity}
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Low-Stock Threshold</label>
                <input
                  type="number"
                  min={0}
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Expiry Date (YYYY-MM-DD, optional)</label>
                <input
                  type="date"
                  value={editExpiry}
                  onChange={(e) => setEditExpiry(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="button" onClick={() => setEditingItem(null)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-teal-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-800">
                  Save Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Inventory Batch Modal */}
      {addingStock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Add Inventory Batch</h3>
              <button type="button" onClick={() => setAddingStock(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateStock} className="space-y-3 px-5 py-4">
              {addError && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                  {addError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700">Supplier</label>
                <select
                  value={newSupId}
                  onChange={(e) => setNewSupId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {snapshot.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.zone_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ItemCategory)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Item Name</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Infant Supplies"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Quantity</label>
                  <input type="number" min={0} value={newQty} onChange={(e) => setNewQty(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Unit</label>
                  <input type="text" required value={newUnit} onChange={(e) => setNewUnit(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Threshold</label>
                  <input type="number" min={0} value={newThreshold} onChange={(e) => setNewThreshold(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Expiry Date (optional)</label>
                <input type="date" value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="button" onClick={() => setAddingStock(false)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">Cancel</button>
                <button type="submit" className="rounded-md bg-teal-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-800">Add Stock</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
