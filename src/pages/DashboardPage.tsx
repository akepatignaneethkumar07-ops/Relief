import React, { useState } from 'react';
import { AlertTriangle, CloudRain, Play, Plus } from 'lucide-react';
import type { OpsSnapshot, Recommendation, UserRole } from '../../shared/types.ts';
import { DispatchPlannerPanel } from '../components/DispatchPlannerPanel.tsx';
import { OperationsMap } from '../components/OperationsMap.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatAgeFromSim, formatShortTime, formatSimTime } from '../lib/format.ts';
import type { NavPageId } from '../components/Layout.tsx';

interface DashboardPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  generatingPlan: boolean;
  busyRecId: string | null;
  onGeneratePlan: () => Promise<void>;
  onOpenCreateRequest: () => void;
  onApproveRec: (rec: Recommendation) => Promise<void>;
  onRejectRec: (rec: Recommendation) => Promise<void>;
  onNavigate: (page: NavPageId) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  snapshot,
  role,
  generatingPlan,
  busyRecId,
  onGeneratePlan,
  onOpenCreateRequest,
  onApproveRec,
  onRejectRec,
  onNavigate,
}) => {
  const { incident, metrics, weather, routes, requests, deliveries, activities } = snapshot;
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const latestWeather = weather[0];
  const blockedCount = routes.filter((r) => r.condition === 'Blocked').length;
  const cautionCount = routes.filter((r) => r.condition === 'Caution').length;

  const urgentRequests = requests
    .filter((r) => r.status !== 'Fulfilled' && r.status !== 'Cancelled')
    .slice(0, 5);

  const activeDeliveries = deliveries.filter(
    (d) => d.status !== 'Delivered' && d.status !== 'Cancelled'
  );

  const summaryCards = [
    { label: 'Open Requests', value: metrics.open_requests, tone: 'text-slate-900', accent: 'border-t-slate-400' },
    {
      label: 'Critical Requests',
      value: metrics.critical_requests,
      tone: metrics.critical_requests > 0 ? 'text-red-700' : 'text-slate-900',
      accent: metrics.critical_requests > 0 ? 'border-t-red-500' : 'border-t-slate-300',
    },
    { label: 'Available Vehicles', value: metrics.available_vehicles, tone: 'text-emerald-700', accent: 'border-t-emerald-500' },
    { label: 'Active Deliveries', value: metrics.active_deliveries, tone: 'text-teal-700', accent: 'border-t-teal-600' },
    {
      label: 'Delayed Deliveries',
      value: metrics.delayed_deliveries,
      tone: metrics.delayed_deliveries > 0 ? 'text-amber-700' : 'text-slate-900',
      accent: metrics.delayed_deliveries > 0 ? 'border-t-amber-500' : 'border-t-slate-300',
    },
    {
      label: 'Low-Stock / Expired',
      value: metrics.low_stock_items,
      tone: metrics.low_stock_items > 0 ? 'text-amber-700' : 'text-slate-900',
      accent: metrics.low_stock_items > 0 ? 'border-t-amber-500' : 'border-t-slate-300',
    },
  ];

  return (
    <div className="panel-enter space-y-6">
      {/* Flagship Incident Command Hero Banner */}
      <section className="command-hero-surface relative overflow-hidden rounded-xl border border-slate-800 text-white shadow-md">
        {!bannerImgFailed && (
          <img
            src="/src/assets/images/command_basin_banner_1796884565246.jpg"
            alt="Riverbend Basin topographic operations backdrop"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-900/85 to-slate-900/65"
        />

        <div className="relative z-10 flex flex-col gap-5 px-5 py-6 sm:px-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-teal-300">
              <span className="font-semibold tracking-wide">Active Incident Command</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300">{incident.type}</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300">{incident.region}</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-300">
                Updated {formatSimTime(incident.last_updated)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {incident.name}
              </h1>
              <StatusBadge label={`${incident.severity} Severity`} tone="red" />
            </div>

            <p className="text-sm leading-relaxed text-slate-200">{incident.description}</p>

            <p className="text-xs text-slate-300/90">
              Hackathon prototype using fictional simulated data. All dispatch plans require human coordinator approval; no live emergency intelligence or real-world dispatch is performed.
            </p>
          </div>

          {role === 'Coordinator' && (
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenCreateRequest}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-900/80 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap transition-colors"
              >
                <Plus className="h-4 w-4" />
                Create Relief Request
              </button>
              <button
                type="button"
                disabled={generatingPlan}
                onClick={onGeneratePlan}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Play className="h-4 w-4" />
                {generatingPlan ? 'Running Agents...' : 'Generate Dispatch Plan'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Operational Summary Metrics">
        {summaryCards.map((card) => (
          <div key={card.label} className={`ops-kpi-card rounded-lg border-t-2 ${card.accent} px-4 py-3.5`}>
            <div className="text-xs font-medium text-slate-500">{card.label}</div>
            <div className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${card.tone}`}>
              {card.value}
            </div>
          </div>
        ))}
      </section>

      {/* Active Corridor & Weather Advisory Banner */}
      {(latestWeather?.alert_level === 'Warning' || blockedCount > 0) && (
        <section
          aria-label="Operational Corridor Advisory"
          className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-gradient-to-r from-amber-50 via-amber-50/70 to-white px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 sm:items-center">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-semibold">Situation Advisory:</span>{' '}
              <span>
                {blockedCount} blocked corridor(s) and {cautionCount} caution corridor(s) active.
                {latestWeather ? ` Weather ${latestWeather.alert_level}: ${latestWeather.condition}.` : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('fleet')}
            className="self-start sm:self-auto font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 whitespace-nowrap"
          >
            Inspect Routes
          </button>
        </section>
      )}

      {/* Explainable Dispatch Plan */}
      <DispatchPlannerPanel
        plan={snapshot.latest_plan}
        role={role}
        busyId={busyRecId}
        onApprove={onApproveRec}
        onReject={onRejectRec}
      />

      {/* Map + Weather & Route Risk */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <OperationsMap
            zones={snapshot.zones}
            suppliers={snapshot.suppliers}
            vehicles={snapshot.vehicles}
            routes={routes}
            deliveries={deliveries}
            requests={requests}
          />
        </div>

        <div className="space-y-6">
          {/* Weather Panel */}
          <section className="ops-panel rounded-lg overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <CloudRain className="h-4 w-4 text-teal-700" />
                <h2 className="text-sm font-semibold text-slate-900">Simulated Weather</h2>
              </div>
              {latestWeather && <StatusBadge label={latestWeather.alert_level} />}
            </div>
            {latestWeather ? (
              <div className="space-y-2.5 px-4 py-3.5 text-xs">
                <div className="text-sm font-semibold text-slate-900">{latestWeather.condition}</div>
                <p className="text-slate-600 leading-relaxed">{latestWeather.forecast}</p>
                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 font-mono tabular-nums text-slate-700">
                  <div>
                    <span className="block font-sans text-slate-500">Rain</span>
                    {latestWeather.precipitation_mm_hr} mm/hr
                  </div>
                  <div>
                    <span className="block font-sans text-slate-500">Wind</span>
                    {latestWeather.wind_kph} kph
                  </div>
                  <div>
                    <span className="block font-sans text-slate-500">Updated</span>
                    {formatShortTime(latestWeather.timestamp)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 text-xs text-slate-500">No simulated weather updates logged.</div>
            )}
          </section>

          {/* Route Risk Panel */}
          <section className="ops-panel rounded-lg overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">Route Conditions & Risks</h2>
              <button
                type="button"
                onClick={() => onNavigate('fleet')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                Manage Routes
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {routes.map((rt) => (
                <div key={rt.id} className="px-4 py-2.5 text-xs transition-colors hover:bg-slate-50/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {rt.name} <span className="font-mono text-slate-400">({rt.id})</span>
                    </span>
                    <StatusBadge label={rt.condition} />
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    {rt.origin_label} ↔ {rt.destination_label} · {rt.estimated_travel_mins}m
                  </div>
                  <p className="mt-1 text-slate-600">{rt.risk_reason}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Urgent Requests + Active Deliveries + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Urgent Requests */}
        <section className="ops-panel rounded-lg overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Priority Requests</h2>
            <button
              type="button"
              onClick={() => onNavigate('requests')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              View All ({requests.length})
            </button>
          </div>
          {urgentRequests.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">All requests fulfilled or closed.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {urgentRequests.map((req) => (
                <div key={req.id} className="px-4 py-3 text-xs transition-colors hover:bg-slate-50/80">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusBadge label={req.urgency} />
                      <span className="font-semibold text-slate-900 truncate">{req.item_name}</span>
                    </div>
                    <span className="font-mono tabular-nums font-medium text-slate-800 shrink-0">
                      {req.quantity} {req.unit}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-slate-500">
                    <span className="truncate">{req.destination_name}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatAgeFromSim(req.created_at, incident.simulated_time)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active Deliveries */}
        <section className="ops-panel rounded-lg overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Active Deliveries</h2>
            <button
              type="button"
              onClick={() => onNavigate('tower')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              Control Tower
            </button>
          </div>
          {activeDeliveries.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">No active deliveries in transit.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {activeDeliveries.map((del) => (
                <div key={del.id} className="px-4 py-3 text-xs transition-colors hover:bg-slate-50/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {del.id} · {del.vehicle_code}
                    </span>
                    <StatusBadge label={del.status} />
                  </div>
                  <div className="mt-1 text-slate-700">
                    {del.quantity} {del.unit} {del.request_item_name} → {del.destination_name}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-slate-500 font-mono tabular-nums">
                    <span className="font-sans">{del.route_name}</span>
                    <span>ETA {formatShortTime(del.estimated_arrival)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Agent Activity */}
        <section className="ops-panel rounded-lg overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Recent Agent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              Full Log
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {activities.slice(0, 5).map((act) => (
              <div key={act.id} className="px-4 py-3 text-xs transition-colors hover:bg-slate-50/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {act.agent_or_user} · {act.action}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatShortTime(act.event_time)}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 line-clamp-2">{act.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
