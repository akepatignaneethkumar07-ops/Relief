import React, { useEffect, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import type { OpsSnapshot, RouteCondition, UserRole, WeatherAlertLevel } from '../../shared/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { PageBanner } from '../components/PageBanner.tsx';

interface SettingsPageProps {
  snapshot: OpsSnapshot;
  role: UserRole;
  onUpdateIncident: (payload: Record<string, unknown>) => Promise<void>;
  onAddWeather: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateRoute: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onSimulateDelay: (payload: Record<string, unknown>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  snapshot,
  role,
  onUpdateIncident,
  onAddWeather,
  onUpdateRoute,
  onSimulateDelay,
  onResetDemo,
}) => {
  const { incident, routes, deliveries } = snapshot;

  const [incName, setIncName] = useState(incident.name);
  const [incSeverity, setIncSeverity] = useState(incident.severity);
  const [simTime, setSimTime] = useState(incident.simulated_time.slice(0, 16));
  const [incDesc, setIncDesc] = useState(incident.description);

  const [wCond, setWCond] = useState('Flash Runoff Squall');
  const [wForecast, setWForecast] = useState('2 hours of heavy rain expected in North Bank & Central Market.');
  const [wAlert, setWAlert] = useState<WeatherAlertLevel>('Warning');
  const [wRain, setWRain] = useState('28');
  const [wWind, setWWind] = useState('46');

  const [selRouteId, setSelRouteId] = useState(routes[1]?.id ?? routes[0]?.id ?? '');
  const [selRouteCond, setSelRouteCond] = useState<RouteCondition>(routes[1]?.condition ?? 'Blocked');
  const [selRouteReason, setSelRouteReason] = useState('Simulated surge overflow on levee crossing.');

  const activeDeliveries = deliveries.filter((d) => d.status !== 'Delivered' && d.status !== 'Cancelled');
  const [selDelId, setSelDelId] = useState(activeDeliveries[0]?.id ?? '');
  const [delayMins, setDelayMins] = useState('30');
  const [delayReason, setDelayReason] = useState('Simulated debris clearance hold on corridor.');

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIncName(incident.name);
    setIncSeverity(incident.severity);
    setSimTime(incident.simulated_time.slice(0, 16));
    setIncDesc(incident.description);
  }, [incident]);

  useEffect(() => {
    if (activeDeliveries.length > 0 && !activeDeliveries.some((d) => d.id === selDelId)) {
      setSelDelId(activeDeliveries[0].id);
    }
  }, [activeDeliveries, selDelId]);

  const isCoordinator = role === 'Coordinator';

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator) return;
    setBusy(true);
    try {
      await onUpdateIncident({
        name: incName.trim(),
        severity: incSeverity,
        simulated_time: simTime.length === 16 ? `${simTime}:00` : simTime,
        description: incDesc.trim(),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleWeatherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator) return;
    setBusy(true);
    try {
      await onAddWeather({
        condition: wCond.trim(),
        forecast: wForecast.trim(),
        alert_level: wAlert,
        precipitation_mm_hr: Number(wRain),
        wind_kph: Number(wWind),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRouteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator || !selRouteId) return;
    setBusy(true);
    try {
      await onUpdateRoute(selRouteId, {
        condition: selRouteCond,
        risk_reason: selRouteReason.trim(),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCoordinator || !selDelId) return;
    setBusy(true);
    try {
      await onSimulateDelay({
        delivery_id: selDelId,
        delay_minutes: Number(delayMins),
        reason: delayReason.trim(),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportSnapshot = () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relieflink-swarm-snapshot-${incident.simulated_time.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel-enter space-y-6">
      <PageBanner
        eyebrow="Scenario Simulation Controls"
        title="Settings & Demo Data"
        meta={`Incident ${incident.id}`}
        subtitle="Adjust simulated incident conditions, weather advisories, route states, and delivery delays to test replanning and audit tracking."
        actions={
          isCoordinator ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-400/50 bg-red-950/60 px-4 py-2 text-sm font-medium text-red-100 hover:bg-red-900/80 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo Data
            </button>
          ) : undefined
        }
      />

      {/* Explicit Demo Data Notice */}
      <div className="rounded-lg border border-amber-200 bg-gradient-to-r from-amber-50 to-white px-5 py-3.5 text-xs text-amber-900 leading-relaxed">
        <strong>Simulated Environment Notice:</strong> All incident records, weather alerts, road conditions, supplier inventories, vehicle locations, and agent recommendations in ReliefLink Swarm are fictional hackathon demonstration data. This prototype does not connect to live emergency feeds, verified routing APIs, or real-world dispatch hardware.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Incident & Simulated Clock */}
        <section className="ops-panel rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">Incident Details & Simulated Clock</h2>
          <form onSubmit={handleIncidentSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Incident Name</label>
              <input
                type="text"
                disabled={!isCoordinator}
                value={incName}
                onChange={(e) => setIncName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Severity</label>
                <select
                  disabled={!isCoordinator}
                  value={incSeverity}
                  onChange={(e) => setIncSeverity(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Moderate">Moderate</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Simulated Time</label>
                <input
                  type="datetime-local"
                  disabled={!isCoordinator}
                  value={simTime}
                  onChange={(e) => setSimTime(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Incident Summary</label>
              <textarea
                rows={2}
                disabled={!isCoordinator}
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            {isCoordinator && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Save Incident & Time
              </button>
            )}
          </form>
        </section>

        {/* Add Simulated Weather Update */}
        <section className="ops-panel rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">Add Simulated Weather Update</h2>
          <form onSubmit={handleWeatherSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Condition</label>
                <input
                  type="text"
                  disabled={!isCoordinator}
                  value={wCond}
                  onChange={(e) => setWCond(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Alert Level</label>
                <select
                  disabled={!isCoordinator}
                  value={wAlert}
                  onChange={(e) => setWAlert(e.target.value as WeatherAlertLevel)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="Normal">Normal</option>
                  <option value="Advisory">Advisory</option>
                  <option value="Watch">Watch</option>
                  <option value="Warning">Warning</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Rain (mm/hr)</label>
                <input
                  type="number"
                  min={0}
                  disabled={!isCoordinator}
                  value={wRain}
                  onChange={(e) => setWRain(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Wind (kph)</label>
                <input
                  type="number"
                  min={0}
                  disabled={!isCoordinator}
                  value={wWind}
                  onChange={(e) => setWWind(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Forecast</label>
              <textarea
                rows={2}
                disabled={!isCoordinator}
                value={wForecast}
                onChange={(e) => setWForecast(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            {isCoordinator && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Publish Simulated Weather
              </button>
            )}
          </form>
        </section>

        {/* Change Route Condition for Replanning Demo */}
        <section className="ops-panel rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">Change Route Condition (Replanning Demo)</h2>
          <form onSubmit={handleRouteSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Route</label>
                <select
                  disabled={!isCoordinator}
                  value={selRouteId}
                  onChange={(e) => setSelRouteId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}: {r.name} ({r.condition})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">New Condition</label>
                <select
                  disabled={!isCoordinator}
                  value={selRouteCond}
                  onChange={(e) => setSelRouteCond(e.target.value as RouteCondition)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="Open">Open</option>
                  <option value="Caution">Caution</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Condition Reason</label>
              <input
                type="text"
                disabled={!isCoordinator}
                value={selRouteReason}
                onChange={(e) => setSelRouteReason(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            {isCoordinator && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Apply Route Change
              </button>
            )}
          </form>
        </section>

        {/* Simulate Vehicle Delay */}
        <section className="ops-panel rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">Simulate Vehicle Delay</h2>
          <form onSubmit={handleDelaySubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Active Delivery</label>
                <select
                  disabled={!isCoordinator || activeDeliveries.length === 0}
                  value={selDelId}
                  onChange={(e) => setSelDelId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  {activeDeliveries.length === 0 ? (
                    <option value="">No active deliveries</option>
                  ) : (
                    activeDeliveries.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.id} · {d.vehicle_code} ({d.status})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Delay (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  disabled={!isCoordinator}
                  value={delayMins}
                  onChange={(e) => setDelayMins(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Delay Reason</label>
              <input
                type="text"
                disabled={!isCoordinator}
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            {isCoordinator && (
              <button
                type="submit"
                disabled={busy || activeDeliveries.length === 0}
                className="rounded-md bg-amber-600 px-4 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Trigger Simulated Delay
              </button>
            )}
          </form>
        </section>
      </div>

      {/* GitHub & Snapshot Export Card */}
      <section className="ops-panel rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Repository & Scenario Export</h2>
            <p className="mt-1 text-xs text-slate-600">
              Includes full README.md, local Git repository setup, and downloadable JSON snapshot of the current simulated database state.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportSnapshot}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Scenario JSON
          </button>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-slate-900 px-4 py-3 font-mono text-xs text-slate-100">
{`git remote add origin https://github.com/<your-username>/relieflink-swarm.git
git branch -M main
git push -u origin main`}
        </pre>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Demo Data to Riverbend Flood Baseline?"
        description="All created requests, approved deliveries, stock adjustments, weather updates, and audit logs will be restored to the initial Riverbend Flood Response scenario."
        confirmLabel="Reset Demo Data"
        destructive
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await onResetDemo();
            setConfirmResetOpen(false);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
