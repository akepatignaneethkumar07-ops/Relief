import React, { useMemo, useState } from 'react';
import type { AffectedZone, Delivery, ReliefRequest, RouteRecord, Supplier, Vehicle } from '../../shared/types.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface OperationsMapProps {
  zones: AffectedZone[];
  suppliers: Supplier[];
  vehicles: Vehicle[];
  routes: RouteRecord[];
  deliveries: Delivery[];
  requests: ReliefRequest[];
}

type SelectedEntity =
  | { kind: 'zone'; data: AffectedZone }
  | { kind: 'route'; data: RouteRecord }
  | { kind: 'supplier'; data: Supplier }
  | { kind: 'vehicle'; data: Vehicle }
  | null;

export const OperationsMap: React.FC<OperationsMapProps> = ({
  zones,
  suppliers,
  vehicles,
  routes,
  deliveries,
  requests,
}) => {
  const [selected, setSelected] = useState<SelectedEntity>(null);
  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);

  const activeRouteIds = useMemo(
    () =>
      new Set(
        deliveries
          .filter((d) => d.status === 'Approved' || d.status === 'Picked Up' || d.status === 'In Transit' || d.status === 'Delayed')
          .map((d) => d.route_id)
      ),
    [deliveries]
  );

  const openRequestsByZone = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of requests) {
      if (r.status !== 'Fulfilled' && r.status !== 'Cancelled') {
        map.set(r.zone_id, (map.get(r.zone_id) ?? 0) + 1);
      }
    }
    return map;
  }, [requests]);

  // Offset parallel routes between the same two zones so North Bridge Direct and Ridgeway Bypass do not overlap
  const routeOffsets = useMemo(() => {
    const pairCount = new Map<string, number>();
    const result = new Map<string, number>();
    for (const rt of routes) {
      const pairKey = [rt.origin_zone_id, rt.destination_zone_id].sort().join(':');
      const idx = pairCount.get(pairKey) ?? 0;
      pairCount.set(pairKey, idx + 1);
      result.set(rt.id, idx === 0 ? 0 : idx % 2 === 1 ? -34 : 34);
    }
    return result;
  }, [routes]);

  const routeColor = (condition: RouteRecord['condition']) => {
    if (condition === 'Blocked') return '#DC2626';
    if (condition === 'Caution') return '#D97706';
    return '#16A34A';
  };

  return (
    <div className="ops-panel rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Riverbend Basin Operations Schematic</h2>
          <p className="text-xs text-slate-500">
            Simulated schematic coordinates · Click any zone, route, supplier, or vehicle to inspect
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-emerald-600 inline-block" /> Open Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-600 inline-block" /> Caution
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-red-600 inline-block" /> Blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-700 inline-block" /> Supplier
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-900 inline-block" /> Vehicle
          </span>
        </div>
      </div>

      <div className="p-3 sm:p-4">
        <div className="relative overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          <svg
            viewBox="0 0 800 420"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Simulated schematic map of Riverbend Basin zones, suppliers, vehicles, and routes"
          >
            {/* Subtle basin contour grid */}
            <defs>
              <pattern id="basin-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E2E8F0" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="800" height="420" fill="url(#basin-grid)" />

            {/* Riverbend River */}
            <path
              d="M 20 215 Q 170 185 320 218 T 610 190 T 785 205"
              fill="none"
              stroke="#BAE6FD"
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M 20 215 Q 170 185 320 218 T 610 190 T 785 205"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="3"
              strokeDasharray="8 6"
              opacity="0.7"
            />
            <text x="405" y="218" textAnchor="middle" className="fill-sky-900 text-[10px] font-medium">
              Riverbend Channel (High Water)
            </text>

            {/* Routes */}
            {routes.map((rt) => {
              const orig = zoneById.get(rt.origin_zone_id);
              const dest = zoneById.get(rt.destination_zone_id);
              if (!orig || !dest) return null;

              const offset = routeOffsets.get(rt.id) ?? 0;
              const mx = (orig.map_x + dest.map_x) / 2 + offset * 1.4;
              const my = (orig.map_y + dest.map_y) / 2 + (offset !== 0 ? -10 : 0);
              const dPath = `M ${orig.map_x} ${orig.map_y} Q ${mx} ${my} ${dest.map_x} ${dest.map_y}`;
              const color = routeColor(rt.condition);
              const isActiveDelivery = activeRouteIds.has(rt.id);
              const isSelected = selected?.kind === 'route' && selected.data.id === rt.id;

              return (
                <g
                  key={rt.id}
                  onClick={() => setSelected({ kind: 'route', data: rt })}
                  className="cursor-pointer"
                >
                  {isActiveDelivery && (
                    <path d={dPath} fill="none" stroke="#0D9488" strokeWidth="8" opacity="0.22" />
                  )}
                  <path
                    d={dPath}
                    fill="none"
                    stroke={color}
                    strokeWidth={isSelected ? 4 : 2.5}
                    strokeDasharray={rt.condition === 'Open' ? undefined : '7 5'}
                  />
                  {/* Midpoint label */}
                  <g transform={`translate(${(orig.map_x + 2 * mx + dest.map_x) / 4}, ${(orig.map_y + 2 * my + dest.map_y) / 4})`}>
                    <rect
                      x="-38"
                      y="-10"
                      width="76"
                      height="18"
                      rx="3"
                      fill="#FFFFFF"
                      stroke={isSelected ? '#0F172A' : color}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      className="fill-slate-800 text-[9px] font-mono font-medium"
                    >
                      {rt.id} · {rt.condition}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Affected Zones & Destinations */}
            {zones.map((z) => {
              const reqCount = openRequestsByZone.get(z.id) ?? 0;
              const isSelected = selected?.kind === 'zone' && selected.data.id === z.id;
              const zoneStroke =
                z.risk_level === 'High' ? '#DC2626' : z.risk_level === 'Moderate' ? '#D97706' : '#0F766E';

              return (
                <g
                  key={z.id}
                  transform={`translate(${z.map_x}, ${z.map_y})`}
                  onClick={() => setSelected({ kind: 'zone', data: z })}
                  className="cursor-pointer"
                >
                  <circle
                    r={isSelected ? 34 : 30}
                    fill="#FFFFFF"
                    fillOpacity="0.92"
                    stroke={zoneStroke}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  <text y="-3" textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
                    {z.name}
                  </text>
                  <text y="11" textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                    {reqCount} req · {z.risk_level}
                  </text>
                </g>
              );
            })}

            {/* Suppliers */}
            {suppliers.map((s) => {
              const isSelected = selected?.kind === 'supplier' && selected.data.id === s.id;
              return (
                <g
                  key={s.id}
                  transform={`translate(${s.map_x}, ${s.map_y})`}
                  onClick={() => setSelected({ kind: 'supplier', data: s })}
                  className="cursor-pointer"
                >
                  <rect
                    x="-9"
                    y="-9"
                    width="18"
                    height="18"
                    rx="3"
                    fill={s.operating_status === 'Limited' ? '#D97706' : s.operating_status === 'Closed' ? '#DC2626' : '#0F766E'}
                    stroke={isSelected ? '#0F172A' : '#FFFFFF'}
                    strokeWidth={2}
                  />
                  <text y="21" textAnchor="middle" className="fill-slate-700 text-[9px] font-mono font-semibold">
                    {s.id}
                  </text>
                </g>
              );
            })}

            {/* Vehicles */}
            {vehicles.map((v) => {
              const isSelected = selected?.kind === 'vehicle' && selected.data.id === v.id;
              const fill =
                v.status === 'Available'
                  ? '#16A34A'
                  : v.status === 'In Transit' || v.status === 'Assigned'
                  ? '#0F172A'
                  : '#64748B';
              return (
                <g
                  key={v.id}
                  transform={`translate(${v.map_x}, ${v.map_y})`}
                  onClick={() => setSelected({ kind: 'vehicle', data: v })}
                  className="cursor-pointer"
                >
                  <circle r="8" fill={fill} stroke={isSelected ? '#0D9488' : '#FFFFFF'} strokeWidth={2} />
                  <text y="-11" textAnchor="middle" className="fill-slate-900 text-[8px] font-mono font-semibold">
                    {v.code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Map Item Inspector */}
        {selected && (
          <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            {selected.kind === 'zone' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{selected.data.name}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">Est. affected pop: {selected.data.population_affected.toLocaleString()}</span>
                  <p className="mt-1 text-slate-600">{selected.data.notes}</p>
                </div>
                <StatusBadge label={selected.data.access_status} />
              </div>
            )}
            {selected.kind === 'route' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">
                    {selected.data.name} ({selected.data.id})
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="font-mono text-slate-600">
                    {selected.data.origin_label} ↔ {selected.data.destination_label} · {selected.data.estimated_travel_mins}m · {selected.data.distance_km} km
                  </span>
                  <p className="mt-1 text-slate-600">{selected.data.risk_reason}</p>
                </div>
                <StatusBadge label={selected.data.condition} />
              </div>
            )}
            {selected.kind === 'supplier' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">
                    {selected.data.name} ({selected.data.id})
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">Contact: {selected.data.contact_name} ({selected.data.contact_details})</span>
                  <p className="mt-1 text-slate-600">{selected.data.notes}</p>
                </div>
                <StatusBadge label={selected.data.operating_status} />
              </div>
            )}
            {selected.kind === 'vehicle' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">
                    {selected.data.code} — {selected.data.type}
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="font-mono text-slate-600">
                    Cap: {selected.data.capacity} {selected.data.capacity_unit} · Driver: {selected.data.driver_name}
                  </span>
                  <p className="mt-1 text-slate-600">{selected.data.current_location_label} — {selected.data.notes}</p>
                </div>
                <StatusBadge label={selected.data.status} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
