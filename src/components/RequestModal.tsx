import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AffectedZone, ItemCategory, ReliefRequest, UrgencyLevel } from '../../shared/types.ts';

interface RequestModalProps {
  open: boolean;
  editingRequest: ReliefRequest | null;
  zones: AffectedZone[];
  defaultRequiredBy: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, editId?: string) => Promise<void>;
}

const CATEGORIES: ItemCategory[] = ['Water', 'Food', 'Medical', 'Shelter', 'Hygiene', 'Other'];
const URGENCIES: UrgencyLevel[] = ['Critical', 'High', 'Normal'];

export const RequestModal: React.FC<RequestModalProps> = ({
  open,
  editingRequest,
  zones,
  defaultRequiredBy,
  onClose,
  onSave,
}) => {
  const [itemCategory, setItemCategory] = useState<ItemCategory>('Water');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('100');
  const [unit, setUnit] = useState('cases');
  const [urgency, setUrgency] = useState<UrgencyLevel>('High');
  const [destinationName, setDestinationName] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [requiredBy, setRequiredBy] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingRequest) {
      setItemCategory(editingRequest.item_category);
      setItemName(editingRequest.item_name);
      setQuantity(String(editingRequest.quantity));
      setUnit(editingRequest.unit);
      setUrgency(editingRequest.urgency);
      setDestinationName(editingRequest.destination_name);
      setZoneId(editingRequest.zone_id);
      setContactName(editingRequest.contact_name);
      setContactPhone(editingRequest.contact_phone);
      setRequiredBy(editingRequest.required_by.slice(0, 16));
      setNotes(editingRequest.notes);
    } else {
      setItemCategory('Water');
      setItemName('Drinking Water');
      setQuantity('100');
      setUnit('cases');
      setUrgency('High');
      setDestinationName('');
      setZoneId(zones[0]?.id ?? 'Z-NB');
      setContactName('');
      setContactPhone('');
      setRequiredBy(defaultRequiredBy.slice(0, 16));
      setNotes('');
    }
  }, [open, editingRequest, zones, defaultRequiredBy]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const qty = Number(quantity);
    if (!itemName.trim()) {
      setError('Item name is required.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (!unit.trim()) {
      setError('Unit is required (e.g., cases, kits, units).');
      return;
    }
    if (!destinationName.trim()) {
      setError('Destination name is required.');
      return;
    }
    if (!contactName.trim() || contactPhone.trim().length < 7) {
      setError('Valid contact name and phone number (at least 7 characters) are required.');
      return;
    }
    if (!requiredBy) {
      setError('Required-by time is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          item_category: itemCategory,
          item_name: itemName.trim(),
          quantity: Math.round(qty),
          unit: unit.trim(),
          urgency,
          destination_name: destinationName.trim(),
          zone_id: zoneId,
          contact_name: contactName.trim(),
          contact_phone: contactPhone.trim(),
          required_by: requiredBy.length === 16 ? `${requiredBy}:00` : requiredBy,
          notes: notes.trim(),
        },
        editingRequest?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save request.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="request-modal-title" className="text-lg font-semibold text-slate-900">
              {editingRequest ? `Edit Request ${editingRequest.id}` : 'Create Relief Request'}
            </h2>
            <p className="text-xs text-slate-500">
              Simulated operational record · Validated before saving to dispatch queue
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-teal-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-cat" className="block text-xs font-medium text-slate-700">
                Item Category
              </label>
              <select
                id="req-cat"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as ItemCategory)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-item" className="block text-xs font-medium text-slate-700">
                Item Name
              </label>
              <input
                id="req-item"
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g., Drinking Water, First-Aid Kits"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-qty" className="block text-xs font-medium text-slate-700">
                Quantity
              </label>
              <input
                id="req-qty"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-unit" className="block text-xs font-medium text-slate-700">
                Unit
              </label>
              <input
                id="req-unit"
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="cases, kits, units, packs"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-urgency" className="block text-xs font-medium text-slate-700">
                Urgency
              </label>
              <select
                id="req-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-by" className="block text-xs font-medium text-slate-700">
                Required By (Simulated Time)
              </label>
              <input
                id="req-by"
                type="datetime-local"
                required
                value={requiredBy}
                onChange={(e) => setRequiredBy(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-dest" className="block text-xs font-medium text-slate-700">
                Destination Site Name
              </label>
              <input
                id="req-dest"
                type="text"
                required
                value={destinationName}
                onChange={(e) => setDestinationName(e.target.value)}
                placeholder="e.g., North Bank Shelter"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-zone" className="block text-xs font-medium text-slate-700">
                Affected Zone
              </label>
              <select
                id="req-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.access_status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-contact" className="block text-xs font-medium text-slate-700">
                Requesting Organization / Contact Name
              </label>
              <input
                id="req-contact"
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g., Maya Torres — Site Lead"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-phone" className="block text-xs font-medium text-slate-700">
                Contact Phone
              </label>
              <input
                id="req-phone"
                type="text"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+1 (555) 401-1000"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-notes" className="block text-xs font-medium text-slate-700">
              Operational Notes
            </label>
            <textarea
              id="req-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Access notes, recipient headcount, unloading instructions..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingRequest ? 'Save Changes' : 'Submit Relief Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
