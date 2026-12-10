import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, X, XCircle } from 'lucide-react';
import type { DispatchPlan, Recommendation, UserRole } from '../../shared/types.ts';
import { formatShortTime, formatSimTime } from '../lib/format.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface DispatchPlannerPanelProps {
  plan: DispatchPlan | null;
  role: UserRole;
  busyId: string | null;
  onApprove: (rec: Recommendation) => Promise<void>;
  onReject: (rec: Recommendation) => Promise<void>;
}

export const DispatchPlannerPanel: React.FC<DispatchPlannerPanelProps> = ({
  plan,
  role,
  busyId,
  onApprove,
  onReject,
}) => {
  const [inspectRec, setInspectRec] = useState<Recommendation | null>(null);

  if (!plan) {
    return (
      <div className="ops-panel rounded-lg p-6 text-center">
        <h3 className="text-sm font-semibold text-slate-900">Explainable Demo Agent Workflow</h3>
        <p className="mt-1 text-xs text-slate-600 max-w-xl mx-auto">
          Click <strong>Generate Dispatch Plan</strong> to run the Situation, Supply, Fleet, Route, Dispatch, and Audit agents across open relief requests. Human coordinator approval is required before creating deliveries.
        </p>
      </div>
    );
  }

  return (
    <section className="ops-panel rounded-lg overflow-hidden" aria-label="Dispatch Recommendations">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-semibold text-slate-900">
              Explainable Demo Agent Workflow — Dispatch Plan {plan.id}
            </h2>
            <StatusBadge label={`${plan.feasible_count} Feasible`} tone="green" />
            {plan.infeasible_count > 0 && (
              <StatusBadge label={`${plan.infeasible_count} Blocked`} tone="red" />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">{plan.situation_brief}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500">
          Generated {formatSimTime(plan.created_at)} by {plan.created_by}
        </div>
      </div>

      {plan.recommendations.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-500">
          No unassigned open requests were available when this plan was generated.
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {plan.recommendations.map((rec) => (
            <div key={rec.id} className="px-5 py-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      Rank #{rec.priority_rank}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono text-xs text-slate-600">{rec.request_id}</span>
                    {rec.request && <StatusBadge label={rec.request.urgency} />}
                    <StatusBadge label={rec.feasible ? rec.status : 'No Feasible Plan'} tone={rec.feasible ? undefined : 'red'} />
                    <span className="text-sm font-semibold text-slate-900">
                      {rec.request ? `${rec.request.quantity} ${rec.request.unit} ${rec.request.item_name}` : rec.request_id}
                    </span>
                    <span className="text-xs text-slate-500">
                      → {rec.request?.destination_name} ({rec.request?.zone_name})
                    </span>
                  </div>

                  {rec.feasible && rec.supplier && rec.vehicle && rec.route ? (
                    <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-slate-500 block">Supplier & Stock</span>
                        <span className="font-medium text-slate-900">{rec.supplier.name}</span>
                        <span className="block font-mono tabular-nums text-slate-600">
                          {rec.inventory_item?.unreserved_quantity ?? 0} unreserved {rec.inventory_item?.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Vehicle & Capacity</span>
                        <span className="font-medium text-slate-900">
                          {rec.vehicle.code} ({rec.vehicle.type})
                        </span>
                        <span className="block font-mono tabular-nums text-slate-600">
                          Cap {rec.vehicle.capacity} {rec.vehicle.capacity_unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Route & Condition</span>
                        <span className="font-medium text-slate-900">{rec.route.name}</span>
                        <div className="mt-0.5">
                          <StatusBadge label={rec.route.condition} />
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Travel & ETA</span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {rec.estimated_travel_mins} mins travel
                        </span>
                        <span className="block font-mono tabular-nums text-slate-600">
                          ETA {formatShortTime(rec.estimated_eta)}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <p className="text-xs leading-relaxed text-slate-700">{rec.explanation}</p>

                  {rec.risk_warnings.length > 0 && (
                    <div className="flex flex-wrap items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>{rec.risk_warnings.join(' · ')}</div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInspectRec(rec)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Agent Checks
                  </button>

                  {role === 'Coordinator' && rec.feasible && rec.status === 'Pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => onApprove(rec)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {busyId === rec.id ? 'Approving...' : 'Approve Dispatch'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => onReject(rec)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Agent Check Breakdown Modal */}
      {inspectRec && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agent-checks-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="agent-checks-title" className="text-base font-semibold text-slate-900">
                  Agent Reasoning Trace — {inspectRec.request_id}
                </h3>
                <p className="text-xs text-slate-500">
                  Deterministic multi-agent evaluation · Simulated workflow
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRec(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close trace modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-200 px-5 py-2">
              {inspectRec.checks.map((step) => (
                <div key={step.agent} className="py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{step.agent}</span>
                    <StatusBadge label={step.status} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{step.summary}</p>
                  {step.details.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                      {step.details.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setInspectRec(null)}
                className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
