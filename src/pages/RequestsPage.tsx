import React, { useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Search, X } from 'lucide-react';
import type { OpsSnapshot, ReliefRequest, RequestStatus, UrgencyLevel, UserRole } from '../../shared/types.ts';
import { PageBanner } from '../components/PageBanner.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatSimTime } from '../lib/format.ts';

interface RequestsPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  onCreateRequest: () => void;
  onEditRequest: (req: ReliefRequest) => void;
}

const URGENCY_FILTERS: Array<'All' | UrgencyLevel> = ['All', 'Critical', 'High', 'Normal'];
const STATUS_FILTERS: Array<'All' | RequestStatus> = [
  'All',
  'New',
  'Proposed',
  'Approved',
  'In Transit',
  'Fulfilled',
  'Blocked',
  'Cancelled',
];

export const RequestsPage: React.FC<RequestsPageProps> = ({
  snapshot,
  role,
  onCreateRequest,
  onEditRequest,
}) => {
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<'All' | UrgencyLevel>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | RequestStatus>('All');
  const [zoneFilter, setZoneFilter] = useState<string>('All');
  const [selectedReq, setSelectedReq] = useState<ReliefRequest | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.requests.filter((r) => {
      if (urgencyFilter !== 'All' && r.urgency !== urgencyFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (zoneFilter !== 'All' && r.zone_id !== zoneFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.item_name.toLowerCase().includes(q) ||
        r.item_category.toLowerCase().includes(q) ||
        r.destination_name.toLowerCase().includes(q) ||
        r.contact_name.toLowerCase().includes(q) ||
        (r.zone_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.requests, search, urgencyFilter, statusFilter, zoneFilter]);

  const auditHistory = useMemo(() => {
    if (!selectedReq) return [];
    return snapshot.activities.filter(
      (a) =>
        a.related_request_id === selectedReq.id ||
        (selectedReq.assigned_delivery_id && a.related_delivery_id === selectedReq.assigned_delivery_id)
    );
  }, [selectedReq, snapshot.activities]);

  return (
    <div className="panel-enter space-y-5">
      <PageBanner
        eyebrow="Demand Intake & Prioritization"
        title="Relief Requests"
        meta={`${snapshot.requests.length} total · ${snapshot.metrics.critical_requests} critical open`}
        subtitle="Track, filter, and audit simulated disaster supply requests across affected Riverbend Basin zones."
        actions={
          role === 'Coordinator' ? (
            <button
              type="button"
              onClick={onCreateRequest}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-500 whitespace-nowrap transition-colors"
            >
              <Plus className="h-4 w-4" />
              Create Relief Request
            </button>
          ) : undefined
        }
      />

      {/* Filters */}
      <div className="ops-panel rounded-lg p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, item, destination, contact..."
              aria-label="Search relief requests"
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value as 'All' | UrgencyLevel)}
            aria-label="Filter by urgency"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            {URGENCY_FILTERS.map((u) => (
              <option key={u} value={u}>
                Urgency: {u}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | RequestStatus)}
            aria-label="Filter by status"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="Filter by zone"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="All">Zone: All Zones</option>
            {snapshot.zones.map((z) => (
              <option key={z.id} value={z.id}>
                Zone: {z.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="ops-panel overflow-hidden rounded-lg">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Request ID</th>
                <th className="px-4 py-3 font-semibold">Item & Category</th>
                <th className="px-4 py-3 font-semibold text-right">Quantity</th>
                <th className="px-4 py-3 font-semibold">Urgency</th>
                <th className="px-4 py-3 font-semibold">Destination & Zone</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Delivery</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-sm text-slate-500">
                    No requests match the active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {req.id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{req.item_name}</div>
                      <div className="text-slate-500">{req.item_category}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {req.quantity} {req.unit}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={req.urgency} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{req.destination_name}</div>
                      <div className="text-slate-500">{req.zone_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{req.contact_name}</div>
                      <div className="font-mono text-slate-500">{req.contact_phone}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatSimTime(req.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={req.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                      {req.assigned_delivery_id ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedReq(req)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </button>
                        {role === 'Coordinator' && (
                          <button
                            type="button"
                            onClick={() => onEditRequest(req)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Details & Audit History Modal */}
      {selectedReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="req-detail-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <h2 id="req-detail-title" className="text-base font-semibold text-slate-900">
                  Request {selectedReq.id} — {selectedReq.item_name}
                </h2>
                <StatusBadge label={selectedReq.urgency} />
                <StatusBadge label={selectedReq.status} />
              </div>
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close request details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                <div>
                  <span className="text-slate-500 block">Quantity</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedReq.quantity} {selectedReq.unit} ({selectedReq.item_category})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Destination</span>
                  <span className="font-semibold text-slate-900">{selectedReq.destination_name}</span>
                  <span className="block text-slate-500">{selectedReq.zone_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Required By</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatSimTime(selectedReq.required_by)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Contact</span>
                  <span className="text-slate-900">{selectedReq.contact_name}</span>
                  <span className="block font-mono text-slate-600">{selectedReq.contact_phone}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Created At</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatSimTime(selectedReq.created_at)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Assigned Delivery</span>
                  <span className="font-mono text-slate-900">{selectedReq.assigned_delivery_id ?? 'Unassigned'}</span>
                </div>
              </div>

              {selectedReq.notes && (
                <div>
                  <div className="font-semibold text-slate-700">Operational Notes</div>
                  <p className="mt-1 text-slate-600">{selectedReq.notes}</p>
                </div>
              )}

              <div>
                <div className="font-semibold text-slate-900 mb-2">Request Audit History</div>
                {auditHistory.length === 0 ? (
                  <p className="text-slate-500">No logged events for this request yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                    {auditHistory.map((ev) => (
                      <div key={ev.id} className="px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {ev.agent_or_user} · {ev.action}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">{formatSimTime(ev.event_time)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">{ev.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
