import React, { useMemo, useState } from 'react';
import { Clock, Truck } from 'lucide-react';
import type { Delivery, DeliveryStatus, OpsSnapshot, UserRole } from '../../shared/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { PageBanner } from '../components/PageBanner.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatShortTime, formatSimTime } from '../lib/format.ts';

interface ControlTowerPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  onUpdateDeliveryStatus: (id: string, status: DeliveryStatus, notes: string) => Promise<void>;
}

const NEXT_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  Proposed: ['Approved', 'Cancelled'],
  Approved: ['Picked Up', 'Delayed', 'Cancelled'],
  'Picked Up': ['In Transit', 'Delayed', 'Cancelled'],
  'In Transit': ['Delivered', 'Delayed', 'Cancelled'],
  Delayed: ['In Transit', 'Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

export const ControlTowerPage: React.FC<ControlTowerPageProps> = ({
  snapshot,
  role,
  onUpdateDeliveryStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | DeliveryStatus>('All');
  const [selectedId, setSelectedId] = useState<string>(snapshot.deliveries[0]?.id ?? '');
  const [transitionNote, setTransitionNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Delivery | null>(null);

  const filtered = useMemo(
    () =>
      snapshot.deliveries.filter(
        (d) => statusFilter === 'All' || d.status === statusFilter
      ),
    [snapshot.deliveries, statusFilter]
  );

  const selectedDelivery =
    snapshot.deliveries.find((d) => d.id === selectedId) ?? filtered[0] ?? null;

  const handleTransition = async (delivery: Delivery, nextStatus: DeliveryStatus) => {
    if (nextStatus === 'Cancelled') {
      setCancelTarget(delivery);
      return;
    }
    setBusy(true);
    try {
      await onUpdateDeliveryStatus(delivery.id, nextStatus, transitionNote);
      setTransitionNote('');
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await onUpdateDeliveryStatus(
        cancelTarget.id,
        'Cancelled',
        transitionNote || 'Cancelled by coordinator; stock reservation and vehicle released.'
      );
      setTransitionNote('');
      setCancelTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-enter space-y-6">
      <PageBanner
        eyebrow="Live Dispatch Execution & Lifecycle"
        title="Delivery Control Tower"
        meta={`${snapshot.metrics.active_deliveries} active · ${snapshot.metrics.delayed_deliveries} delayed`}
        subtitle="Track approved dispatches from pickup to delivery. Cancelling an approved delivery releases inventory reservations and frees the vehicle."
        actions={
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-900/70 border border-slate-700 p-1">
            {(['All', 'Approved', 'Picked Up', 'In Transit', 'Delayed', 'Delivered', 'Cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Deliveries Table */}
        <div className="xl:col-span-2 ops-panel overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Delivery</th>
                  <th className="px-4 py-3 font-semibold">Request & Item</th>
                  <th className="px-4 py-3 font-semibold">Supplier & Vehicle</th>
                  <th className="px-4 py-3 font-semibold">Route</th>
                  <th className="px-4 py-3 font-semibold">Schedule</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No deliveries in this status. Approve a dispatch recommendation to create one.
                    </td>
                  </tr>
                ) : (
                  filtered.map((del) => {
                    const isSelected = selectedDelivery?.id === del.id;
                    return (
                      <tr
                        key={del.id}
                        onClick={() => setSelectedId(del.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-slate-900">{del.id}</div>
                          <div className="text-slate-500">By {del.approved_by}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {del.quantity} {del.unit} {del.request_item_name}
                          </div>
                          <div className="text-slate-500">
                            <span className="font-mono">{del.request_id}</span> → {del.destination_name}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-900">{del.supplier_name}</div>
                          <div className="font-mono text-slate-500">
                            {del.vehicle_code} · {del.driver_name}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-900">{del.route_name}</div>
                          {del.route_condition && <StatusBadge label={del.route_condition} />}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          <div>Dep {formatShortTime(del.estimated_departure)}</div>
                          <div>ETA {formatShortTime(del.estimated_arrival)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge label={del.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Delivery Detail & Timeline */}
        <section className="ops-panel rounded-lg overflow-hidden">
          {selectedDelivery ? (
            <div className="divide-y divide-slate-200">
              <div className="px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 font-mono">{selectedDelivery.id}</h2>
                  <StatusBadge label={selectedDelivery.status} />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {selectedDelivery.quantity} {selectedDelivery.unit} {selectedDelivery.request_item_name} →{' '}
                  {selectedDelivery.destination_name} ({selectedDelivery.destination_zone_name})
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 px-5 py-3.5 text-xs">
                <div>
                  <span className="text-slate-500 block">Linked Request</span>
                  <span className="font-mono font-medium text-slate-900">{selectedDelivery.request_id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Approval</span>
                  <span className="text-slate-900">
                    {selectedDelivery.approval_status} · {selectedDelivery.approved_by}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Supplier</span>
                  <span className="text-slate-900">{selectedDelivery.supplier_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Vehicle & Operator</span>
                  <span className="text-slate-900">
                    {selectedDelivery.vehicle_code} ({selectedDelivery.driver_name})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Route</span>
                  <span className="text-slate-900">{selectedDelivery.route_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">ETA</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatSimTime(selectedDelivery.estimated_arrival)}
                  </span>
                </div>
              </div>

              {role === 'Coordinator' && NEXT_TRANSITIONS[selectedDelivery.status].length > 0 && (
                <div className="space-y-3 px-5 py-4">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Truck className="h-3.5 w-3.5 text-teal-700" />
                    Update Delivery Status
                  </div>
                  <input
                    type="text"
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    placeholder="Optional status note (e.g., arrived at checkpoint)..."
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    {NEXT_TRANSITIONS[selectedDelivery.status].map((nextSt) => (
                      <button
                        key={nextSt}
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(selectedDelivery, nextSt)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                          nextSt === 'Cancelled'
                            ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                            : nextSt === 'Delayed'
                            ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'bg-teal-700 text-white hover:bg-teal-800'
                        }`}
                      >
                        Mark {nextSt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="px-5 py-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Event Timeline
                </div>
                <div className="space-y-2.5">
                  {(selectedDelivery.events ?? []).map((ev) => (
                    <div key={ev.id} className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge label={ev.new_status} />
                        <span className="font-mono tabular-nums text-slate-500">{formatSimTime(ev.event_time)}</span>
                      </div>
                      <div className="mt-1 font-medium text-slate-800">{ev.actor}</div>
                      <p className="mt-0.5 text-slate-600">{ev.notes}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">
              Select a delivery row to inspect details and event timeline.
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel Delivery ${cancelTarget?.id ?? ''}?`}
        description={`Cancelling this approved delivery will release ${cancelTarget?.quantity ?? 0} ${cancelTarget?.unit ?? ''} reserved inventory back to ${cancelTarget?.supplier_name ?? 'the supplier'}, return ${cancelTarget?.vehicle_code ?? 'the vehicle'} to Available, and reopen request ${cancelTarget?.request_id ?? ''}.`}
        confirmLabel="Confirm Cancellation"
        destructive
        busy={busy}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
};
