import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { OpsSnapshot, RouteCondition, RouteRecord, UserRole, Vehicle, VehicleStatus } from '../../shared/types.ts';
import { OperationsMap } from '../components/OperationsMap.tsx';
import { PageBanner } from '../components/PageBanner.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatSimTime } from '../lib/format.ts';

interface FleetPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  onCreateVehicle: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateVehicle: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onUpdateRoute: (id: string, payload: Record<string, unknown>) => Promise<void>;
}

export const FleetPage: React.FC<FleetPageProps> = ({
  snapshot,
  role,
  onCreateVehicle,
  onUpdateVehicle,
  onUpdateRoute,
}) => {
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [vCode, setVCode] = useState('');
  const [vType, setVType] = useState('4x4 Utility Van');
  const [vCap, setVCap] = useState('200');
  const [vZone, setVZone] = useState(snapshot.zones[0]?.id ?? 'Z-CM');
  const [vDriver, setVDriver] = useState('');
  const [vContact, setVContact] = useState('');
  const [vError, setVError] = useState<string | null>(null);

  const [editingRoute, setEditingRoute] = useState<RouteRecord | null>(null);
  const [rCond, setRCond] = useState<RouteCondition>('Open');
  const [rReason, setRReason] = useState('');
  const [rMins, setRMins] = useState('25');

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setVError(null);
    const cap = Number(vCap);
    if (!vCode.trim() || !vDriver.trim() || !Number.isFinite(cap) || cap <= 0) {
      setVError('Vehicle code, positive capacity, and driver name are required.');
      return;
    }
    try {
      await onCreateVehicle({
        code: vCode.trim().toUpperCase(),
        type: vType.trim(),
        capacity: Math.round(cap),
        capacity_unit: 'units',
        current_zone_id: vZone,
        current_location_label: `${snapshot.zones.find((z) => z.id === vZone)?.name ?? ''} Staging`,
        driver_name: vDriver.trim(),
        driver_contact: vContact.trim() || '+1 (555) 310-0000',
      });
      setAddingVehicle(false);
      setVCode('');
      setVDriver('');
      setVContact('');
    } catch (err) {
      setVError(err instanceof Error ? err.message : 'Failed to register vehicle.');
    }
  };

  const openRouteEdit = (rt: RouteRecord) => {
    setEditingRoute(rt);
    setRCond(rt.condition);
    setRReason(rt.risk_reason);
    setRMins(String(rt.estimated_travel_mins));
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoute) return;
    await onUpdateRoute(editingRoute.id, {
      condition: rCond,
      risk_reason: rReason.trim(),
      estimated_travel_mins: Math.max(1, Number(rMins)),
    });
    setEditingRoute(null);
  };

  const handleVehicleStatus = async (v: Vehicle, status: VehicleStatus) => {
    await onUpdateVehicle(v.id, { status });
  };

  return (
    <div className="panel-enter space-y-6">
      <PageBanner
        eyebrow="Simulated Fleet & Corridor Status"
        title="Vehicles & Routes"
        meta={`${snapshot.metrics.available_vehicles}/${snapshot.vehicles.length} available · ${snapshot.routes.filter((r) => r.condition === 'Blocked').length} blocked routes`}
        subtitle="All vehicle coordinates, capacities, and road conditions are simulated for disaster routing exercises."
        actions={
          role === 'Coordinator' ? (
            <button
              type="button"
              onClick={() => {
                setAddingVehicle(true);
                setVError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-500 whitespace-nowrap transition-colors"
            >
              <Plus className="h-4 w-4" />
              Register Vehicle
            </button>
          ) : undefined
        }
      />

      {/* Schematic Route & Fleet Map */}
      <OperationsMap
        zones={snapshot.zones}
        suppliers={snapshot.suppliers}
        vehicles={snapshot.vehicles}
        routes={snapshot.routes}
        deliveries={snapshot.deliveries}
        requests={snapshot.requests}
      />

      {/* Vehicles Table */}
      <section className="ops-panel rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Fleet Readiness ({snapshot.vehicles.length} Simulated Vehicles)</h2>
          <span className="text-xs text-slate-500">Simulated GPS coordinates</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Vehicle ID & Type</th>
                <th className="px-4 py-3 font-semibold text-right">Capacity</th>
                <th className="px-4 py-3 font-semibold">Current Location / Zone</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Last Update</th>
                <th className="px-4 py-3 font-semibold">Operator</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
                {role === 'Coordinator' && <th className="px-4 py-3 font-semibold text-right">Set Status</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {snapshot.vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-slate-900">{v.code}</div>
                    <div className="text-slate-500">{v.type}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {v.capacity} {v.capacity_unit}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{v.current_zone_name}</div>
                    <div className="text-slate-500">{v.current_location_label}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={v.status} />
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatSimTime(v.last_location_update)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-900">{v.driver_name}</div>
                    <div className="font-mono text-slate-500">{v.driver_contact}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs">{v.notes}</td>
                  {role === 'Coordinator' && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <select
                        aria-label={`Vehicle status for ${v.code}`}
                        value={v.status}
                        onChange={(e) => handleVehicleStatus(v, e.target.value as VehicleStatus)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                      >
                        <option value="Available">Available</option>
                        <option value="Assigned">Assigned</option>
                        <option value="In Transit">In Transit</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Offline">Offline</option>
                      </select>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Routes Board */}
      <section className="ops-panel rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Corridor & Route Conditions (Simulated)</h2>
          <span className="text-xs text-slate-500">Blocked routes are excluded from dispatch plans</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Route</th>
                <th className="px-4 py-3 font-semibold">Corridor</th>
                <th className="px-4 py-3 font-semibold text-right">Est. Travel</th>
                <th className="px-4 py-3 font-semibold text-right">Distance</th>
                <th className="px-4 py-3 font-semibold">Condition</th>
                <th className="px-4 py-3 font-semibold">Risk Reason</th>
                <th className="px-4 py-3 font-semibold">Assessed</th>
                {role === 'Coordinator' && <th className="px-4 py-3 font-semibold text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {snapshot.routes.map((rt) => (
                <tr key={rt.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{rt.name}</div>
                    <div className="font-mono text-slate-500">{rt.id}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                    {rt.origin_label} ↔ {rt.destination_label}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                    {rt.estimated_travel_mins} min
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                    {rt.distance_km} km
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={rt.condition} />
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-sm">{rt.risk_reason}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatSimTime(rt.last_assessed_at)}
                  </td>
                  {role === 'Coordinator' && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openRouteEdit(rt)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Update Condition
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Register Vehicle Modal */}
      {addingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Register Vehicle</h3>
              <button type="button" onClick={() => setAddingVehicle(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddVehicle} className="space-y-3 px-5 py-4">
              {vError && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                  {vError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Vehicle Code</label>
                  <input type="text" required value={vCode} onChange={(e) => setVCode(e.target.value)} placeholder="RL-TRK-09" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Type</label>
                  <input type="text" required value={vType} onChange={(e) => setVType(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Capacity (units)</label>
                  <input type="number" min={1} required value={vCap} onChange={(e) => setVCap(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Current Zone</label>
                  <select value={vZone} onChange={(e) => setVZone(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    {snapshot.zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Driver Name</label>
                  <input type="text" required value={vDriver} onChange={(e) => setVDriver(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Driver Contact</label>
                  <input type="text" value={vContact} onChange={(e) => setVContact(e.target.value)} placeholder="+1 (555) 310-0009" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="button" onClick={() => setAddingVehicle(false)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">Cancel</button>
                <button type="submit" className="rounded-md bg-teal-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-800">Save Vehicle</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Route Condition Modal */}
      {editingRoute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Update Route — {editingRoute.name}
              </h3>
              <button type="button" onClick={() => setEditingRoute(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRoute} className="space-y-3 px-5 py-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Condition</label>
                <select value={rCond} onChange={(e) => setRCond(e.target.value as RouteCondition)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="Open">Open</option>
                  <option value="Caution">Caution</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Estimated Travel Time (minutes)</label>
                <input type="number" min={1} value={rMins} onChange={(e) => setRMins(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Risk Reason</label>
                <textarea rows={2} value={rReason} onChange={(e) => setRReason(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button type="button" onClick={() => setEditingRoute(null)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">Cancel</button>
                <button type="submit" className="rounded-md bg-teal-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-800">Save Route</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
