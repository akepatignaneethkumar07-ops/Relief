import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ActivityOutcome, OpsSnapshot } from '../../shared/types.ts';
import { PageBanner } from '../components/PageBanner.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatSimTime } from '../lib/format.ts';

interface ActivityPageProps {
  snapshot: OpsSnapshot;
}

const AGENT_DESCRIPTIONS = [
  {
    name: 'Situation Agent',
    role: 'Summarizes incident severity, simulated weather alerts, affected zones, and flags stale confirmations.',
  },
  {
    name: 'Supply Agent',
    role: 'Checks available unreserved inventory by item and supplier, rejecting closed suppliers and expired stock.',
  },
  {
    name: 'Fleet Agent',
    role: 'Verifies vehicle status, location, and capacity limits to prevent undersized or unavailable assignments.',
  },
  {
    name: 'Route Agent',
    role: 'Evaluates road conditions, travel times, and risk notes; strictly excludes blocked routes.',
  },
  {
    name: 'Dispatch Agent',
    role: 'Prioritizes Critical requests first and ranks feasible plans by fastest low-risk ETA without double-booking.',
  },
  {
    name: 'Audit Agent',
    role: 'Records every check, block reason, human approval, rejection, and delivery status change.',
  },
];

export const ActivityPage: React.FC<ActivityPageProps> = ({ snapshot }) => {
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'All' | ActivityOutcome>('All');
  const [actorFilter, setActorFilter] = useState('All');

  const actors = useMemo(() => {
    const set = new Set(snapshot.activities.map((a) => a.agent_role));
    return ['All', ...Array.from(set)];
  }, [snapshot.activities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.activities.filter((a) => {
      if (outcomeFilter !== 'All' && a.outcome !== outcomeFilter) return false;
      if (actorFilter !== 'All' && a.agent_role !== actorFilter) return false;
      if (!q) return true;
      return (
        a.action.toLowerCase().includes(q) ||
        a.explanation.toLowerCase().includes(q) ||
        a.agent_or_user.toLowerCase().includes(q) ||
        (a.related_request_id ?? '').toLowerCase().includes(q) ||
        (a.related_delivery_id ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.activities, search, outcomeFilter, actorFilter]);

  return (
    <div className="panel-enter space-y-6">
      <PageBanner
        eyebrow="Explainable Demo Agent Workflow"
        title="Agent Activity & Audit Log"
        meta={`${snapshot.activities.length} recorded events`}
        subtitle="Deterministic app logic recording every situation check, supply validation, route exclusion, recommendation, coordinator approval, and delivery update."
      />

      {/* Specialized Agents Overview */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Explainable Agent Roles">
        {AGENT_DESCRIPTIONS.map((ag) => (
          <div key={ag.name} className="ops-kpi-card rounded-lg px-4 py-3.5">
            <div className="text-xs font-semibold text-slate-900">{ag.name}</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{ag.role}</p>
          </div>
        ))}
      </section>

      {/* Filters */}
      <div className="ops-panel rounded-lg p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, request ID, delivery ID..."
              aria-label="Search activity feed"
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            aria-label="Filter by agent or user role"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          >
            {actors.map((a) => (
              <option key={a} value={a}>
                Role: {a}
              </option>
            ))}
          </select>

          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as 'All' | ActivityOutcome)}
            aria-label="Filter by outcome"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          >
            {(['All', 'Success', 'Warning', 'Blocked', 'Info'] as const).map((o) => (
              <option key={o} value={o}>
                Outcome: {o}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chronological Activity Table */}
      <section className="ops-panel overflow-hidden rounded-lg">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Event Time</th>
                <th className="px-4 py-3 font-semibold">Agent / User</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Related Record</th>
                <th className="px-4 py-3 font-semibold">Outcome</th>
                <th className="px-4 py-3 font-semibold">Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    No activity entries match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatSimTime(act.event_time)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{act.agent_or_user}</div>
                      <div className="text-slate-500">{act.agent_role}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {act.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                      {[act.related_request_id, act.related_delivery_id].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={act.outcome} />
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-xl leading-relaxed">
                      {act.explanation}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
