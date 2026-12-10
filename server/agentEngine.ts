import type { DatabaseSync } from 'node:sqlite';
import type {
  AffectedZone,
  AgentCheckStep,
  DispatchPlan,
  Incident,
  InventoryItem,
  ReliefRequest,
  RouteRecord,
  Supplier,
  Vehicle,
  WeatherUpdate,
} from '../shared/types.ts';
import { addMinutesToIso, getSnapshot } from './queries.ts';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString().slice(-4)}${rand}`;
}

function urgencyRank(urgency: string): number {
  if (urgency === 'Critical') return 1;
  if (urgency === 'High') return 2;
  return 3;
}

function hoursBetween(laterIso: string, earlierIso: string): number {
  const a = new Date(laterIso).getTime();
  const b = new Date(earlierIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, (a - b) / 3600000);
}

export function logActivity(
  db: DatabaseSync,
  params: {
    eventTime: string;
    actor: string;
    agentRole: string;
    action: string;
    requestId?: string | null;
    deliveryId?: string | null;
    explanation: string;
    outcome: 'Success' | 'Warning' | 'Blocked' | 'Info';
  }
): void {
  db.prepare(
    `INSERT INTO agent_activity (id, event_time, agent_or_user, agent_role, action, related_request_id, related_delivery_id, explanation, outcome, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    genId('ACT'),
    params.eventTime,
    params.actor,
    params.agentRole,
    params.action,
    params.requestId ?? null,
    params.deliveryId ?? null,
    params.explanation,
    params.outcome
  );
}

export function generateDispatchPlan(db: DatabaseSync, coordinatorName: string): DispatchPlan {
  const incident = db.prepare('SELECT * FROM incidents LIMIT 1').get() as unknown as Incident;
  const zones = db.prepare('SELECT * FROM affected_zones').all() as unknown as AffectedZone[];
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const simTime = incident.simulated_time;
  const simDate = simTime.slice(0, 10);

  const latestWeather = db
    .prepare('SELECT * FROM weather_updates ORDER BY timestamp DESC, id DESC LIMIT 1')
    .get() as unknown as WeatherUpdate | undefined;

  const suppliers = db.prepare('SELECT * FROM suppliers').all() as unknown as Supplier[];
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

  const inventory = db.prepare('SELECT * FROM inventory_items').all() as unknown as InventoryItem[];
  const vehicles = db.prepare('SELECT * FROM vehicles').all() as unknown as Vehicle[];
  const routes = db.prepare('SELECT * FROM routes').all() as unknown as RouteRecord[];

  const candidateRequests = (
    db
      .prepare(
        `SELECT * FROM relief_requests
         WHERE status IN ('New', 'Planning', 'Proposed', 'Blocked')
           AND assigned_delivery_id IS NULL`
      )
      .all() as unknown as ReliefRequest[]
  ).sort((a, b) => {
    const uDiff = urgencyRank(a.urgency) - urgencyRank(b.urgency);
    if (uDiff !== 0) return uDiff;
    const reqByDiff = a.required_by.localeCompare(b.required_by);
    if (reqByDiff !== 0) return reqByDiff;
    return a.created_at.localeCompare(b.created_at);
  });

  // Step 1: Situation Agent brief
  const blockedRoutes = routes.filter((r) => r.condition === 'Blocked');
  const cautionRoutes = routes.filter((r) => r.condition === 'Caution');
  const staleSuppliers = suppliers.filter((s) => hoursBetween(simTime, s.last_confirmed_at) > 2);
  const weatherAgeHrs = latestWeather ? hoursBetween(simTime, latestWeather.timestamp) : 99;

  const situationFlags: string[] = [];
  if (latestWeather && (latestWeather.alert_level === 'Warning' || latestWeather.alert_level === 'Watch')) {
    situationFlags.push(`${latestWeather.alert_level} weather active: ${latestWeather.condition} (${latestWeather.precipitation_mm_hr} mm/hr)`);
  }
  if (weatherAgeHrs > 2) {
    situationFlags.push(`Weather feed is ${weatherAgeHrs.toFixed(1)}h old (stale check)`);
  }
  if (blockedRoutes.length > 0) {
    situationFlags.push(`${blockedRoutes.length} route(s) blocked: ${blockedRoutes.map((r) => r.name).join(', ')}`);
  }
  if (cautionRoutes.length > 0) {
    situationFlags.push(`${cautionRoutes.length} route(s) on caution: ${cautionRoutes.map((r) => r.name).join(', ')}`);
  }
  if (staleSuppliers.length > 0) {
    situationFlags.push(`Stale confirmation (>2h): ${staleSuppliers.map((s) => s.name).join(', ')}`);
  }

  const situationBrief =
    `${incident.name} (${incident.severity} ${incident.type} · ${incident.region}). ` +
    `${candidateRequests.length} unassigned request(s) evaluated at simulated time ${simTime.replace('T', ' ').slice(0, 16)}. ` +
    (situationFlags.length > 0 ? situationFlags.join(' | ') : 'All corridors and weather conditions nominal.');

  logActivity(db, {
    eventTime: simTime,
    actor: 'Situation Agent',
    agentRole: 'Situation Agent',
    action: 'Incident Situation Assessment',
    explanation: situationBrief,
    outcome: blockedRoutes.length > 0 || latestWeather?.alert_level === 'Warning' ? 'Warning' : 'Info',
  });

  // Expire any previous pending recommendations before generating fresh ranked batch
  db.prepare(`UPDATE recommendations SET status = 'Rejected', decision_notes = 'Superseded by newer dispatch plan.' WHERE status = 'Pending'`).run();

  const planId = genId('PLN');
  const batchInvAllocated = new Map<string, number>();
  const batchBookedVehicles = new Set<string>();

  let feasibleCount = 0;
  let infeasibleCount = 0;

  interface RecDraft {
    id: string;
    request: ReliefRequest;
    priorityRank: number;
    feasible: boolean;
    supplierId: string | null;
    inventoryItemId: string | null;
    vehicleId: string | null;
    routeId: string | null;
    quantityAllocated: number;
    travelMins: number | null;
    eta: string | null;
    riskWarnings: string[];
    explanation: string;
    checks: AgentCheckStep[];
    status: 'Pending' | 'Blocked';
  }

  const drafts: RecDraft[] = [];

  for (let idx = 0; idx < candidateRequests.length; idx++) {
    const req = candidateRequests[idx];
    const destZone = zoneMap.get(req.zone_id);
    const checks: AgentCheckStep[] = [];

    // Situation Agent check for this request
    const zoneWarnings: string[] = [];
    if (destZone && destZone.risk_level === 'High') {
      zoneWarnings.push(`${destZone.name} is High Risk (${destZone.access_status}).`);
    }
    if (latestWeather && latestWeather.alert_level === 'Warning') {
      zoneWarnings.push(`Weather Warning: ${latestWeather.condition}.`);
    }
    checks.push({
      agent: 'Situation Agent',
      status: zoneWarnings.length > 0 ? 'Warning' : 'Passed',
      summary: `${req.urgency} priority request for ${req.quantity} ${req.unit} ${req.item_name} → ${req.destination_name} (${destZone?.name ?? req.zone_id}).`,
      details: zoneWarnings.length > 0 ? zoneWarnings : ['Zone access and weather advisories within operating limits.'],
    });

    // Supply Agent check
    const matchingInv = inventory.filter(
      (i) => i.item_name.toLowerCase() === req.item_name.toLowerCase()
    );
    const validSupplyCandidates: Array<{ inv: InventoryItem; sup: Supplier; unreserved: number }> = [];
    const supplyRejections: string[] = [];

    for (const inv of matchingInv) {
      const sup = supplierMap.get(inv.supplier_id);
      if (!sup) continue;
      if (sup.operating_status === 'Closed') {
        supplyRejections.push(`${sup.name}: supplier status is Closed.`);
        continue;
      }
      if (inv.expiry_date && inv.expiry_date <= simDate) {
        supplyRejections.push(`${sup.name} (${inv.id}): ${inv.available_quantity} ${inv.unit} rejected — expired on ${inv.expiry_date}.`);
        continue;
      }
      const alreadyReservedInBatch = batchInvAllocated.get(inv.id) ?? 0;
      const netAvailable = Math.max(0, inv.available_quantity - inv.reserved_quantity - alreadyReservedInBatch);
      if (netAvailable < req.quantity) {
        supplyRejections.push(`${sup.name}: only ${netAvailable} unreserved ${inv.unit} available (${req.quantity} needed).`);
        continue;
      }
      validSupplyCandidates.push({ inv, sup, unreserved: netAvailable });
    }

    if (matchingInv.length === 0) {
      supplyRejections.push(`No supplier stocks "${req.item_name}" in current inventory.`);
    }

    checks.push({
      agent: 'Supply Agent',
      status: validSupplyCandidates.length > 0 ? 'Passed' : 'Failed',
      summary:
        validSupplyCandidates.length > 0
          ? `${validSupplyCandidates.length} supplier(s) have >= ${req.quantity} unreserved, unexpired ${req.unit}.`
          : `Insufficient unexpired stock for ${req.quantity} ${req.unit} of ${req.item_name}.`,
      details: [
        ...validSupplyCandidates.map(
          (c) => `${c.sup.name}: ${c.unreserved} unreserved ${c.inv.unit} available${c.inv.expiry_date ? ` (exp ${c.inv.expiry_date})` : ''}.`
        ),
        ...supplyRejections,
      ],
    });

    // Fleet Agent check
    const validVehicles: Vehicle[] = [];
    const fleetRejections: string[] = [];

    for (const v of vehicles) {
      if (v.status !== 'Available') {
        fleetRejections.push(`${v.code} (${v.type}): status is ${v.status}.`);
        continue;
      }
      if (batchBookedVehicles.has(v.id)) {
        fleetRejections.push(`${v.code}: already allocated earlier in this dispatch batch.`);
        continue;
      }
      if (v.capacity < req.quantity) {
        fleetRejections.push(`${v.code}: capacity ${v.capacity} ${v.capacity_unit} < ${req.quantity} needed.`);
        continue;
      }
      validVehicles.push(v);
    }

    checks.push({
      agent: 'Fleet Agent',
      status: validVehicles.length > 0 ? 'Passed' : 'Failed',
      summary:
        validVehicles.length > 0
          ? `${validVehicles.length} available vehicle(s) meet ${req.quantity} ${req.unit} capacity.`
          : `No available vehicle with capacity >= ${req.quantity} ${req.unit}.`,
      details: [
        ...validVehicles.map((v) => `${v.code} (${v.type}, cap ${v.capacity}, at ${zoneMap.get(v.current_zone_id)?.name ?? v.current_zone_id}).`),
        ...fleetRejections.slice(0, 4),
      ],
    });

    // Route Agent check across valid suppliers
    interface CandidateTuple {
      sup: Supplier;
      inv: InventoryItem;
      unreserved: number;
      vehicle: Vehicle;
      route: RouteRecord;
      totalMins: number;
      score: number;
      warnings: string[];
    }

    const tuples: CandidateTuple[] = [];
    const routeNotes: string[] = [];

    for (const sc of validSupplyCandidates) {
      const supZoneId = sc.sup.zone_id;
      const reqZoneId = req.zone_id;

      // Match direct routes between supplier zone and destination zone (bidirectional road corridor)
      // If same zone, match any local corridor or synthetic intra-zone check using a valid non-blocked route from that zone
      const connectingRoutes = routes.filter((r) => {
        if (supZoneId === reqZoneId) {
          return r.origin_zone_id === supZoneId || r.destination_zone_id === supZoneId;
        }
        return (
          (r.origin_zone_id === supZoneId && r.destination_zone_id === reqZoneId) ||
          (r.origin_zone_id === reqZoneId && r.destination_zone_id === supZoneId)
        );
      });

      const nonBlocked = connectingRoutes.filter((r) => r.condition !== 'Blocked');
      const blockedForPair = connectingRoutes.filter((r) => r.condition === 'Blocked');

      for (const b of blockedForPair) {
        routeNotes.push(`Excluded ${b.name} (Blocked: ${b.risk_reason})`);
      }

      if (nonBlocked.length === 0) {
        routeNotes.push(`No open/caution route between ${zoneMap.get(supZoneId)?.name ?? supZoneId} and ${destZone?.name ?? reqZoneId}.`);
        continue;
      }

      // If intra-zone, pick highest-health open route for record linkage with fast local travel time
      const bestRoutes = supZoneId === reqZoneId
        ? [nonBlocked.sort((a, b) => (a.condition === 'Open' ? 0 : 1) - (b.condition === 'Open' ? 0 : 1))[0]]
        : nonBlocked;

      for (const rt of bestRoutes) {
        for (const veh of validVehicles) {
          const repositionMins = veh.current_zone_id === supZoneId ? 0 : 10;
          const baseMins = supZoneId === reqZoneId ? 12 : rt.estimated_travel_mins;
          const totalMins = baseMins + repositionMins;
          const riskPenalty = rt.condition === 'Caution' ? 12 : 0;
          const score = totalMins + riskPenalty;

          const warnings: string[] = [];
          if (rt.condition === 'Caution') {
            warnings.push(`Caution route (${rt.name}): ${rt.risk_reason}`);
          }
          if (repositionMins > 0) {
            warnings.push(`Vehicle ${veh.code} requires ~${repositionMins}m staging move from ${zoneMap.get(veh.current_zone_id)?.name ?? veh.current_zone_id}.`);
          }
          if (hoursBetween(simTime, sc.sup.last_confirmed_at) > 2) {
            warnings.push(`Supplier stock confirmation is >2h old (${sc.sup.last_confirmed_at.slice(11, 16)}).`);
          }
          if (latestWeather?.alert_level === 'Warning') {
            warnings.push(`Weather Warning active: ${latestWeather.condition}.`);
          }

          tuples.push({
            sup: sc.sup,
            inv: sc.inv,
            unreserved: sc.unreserved,
            vehicle: veh,
            route: rt,
            totalMins,
            score,
            warnings,
          });
        }
      }
    }

    const routePassed = tuples.length > 0;
    const uniqueRoutesEvaluated = Array.from(new Set(tuples.map((t) => `${t.route.name} (${t.route.condition}, ${t.route.estimated_travel_mins}m)`)));

    checks.push({
      agent: 'Route Agent',
      status: routePassed ? (tuples.every((t) => t.route.condition === 'Caution') ? 'Warning' : 'Passed') : 'Failed',
      summary: routePassed
        ? `${uniqueRoutesEvaluated.length} usable corridor(s) found; blocked corridors excluded.`
        : 'No passable corridor available for candidate supplier/destination pairs.',
      details: [...uniqueRoutesEvaluated, ...Array.from(new Set(routeNotes))],
    });

    if (tuples.length > 0) {
      tuples.sort((a, b) => a.score - b.score || b.unreserved - a.unreserved);
      const best = tuples[0];

      // Reserve in batch to prevent double-booking
      batchInvAllocated.set(best.inv.id, (batchInvAllocated.get(best.inv.id) ?? 0) + req.quantity);
      batchBookedVehicles.add(best.vehicle.id);

      const loadBuffer = 15;
      const eta = addMinutesToIso(simTime, best.totalMins + loadBuffer);
      const isIntraZone = best.sup.zone_id === req.zone_id;

      const explanation =
        `Selected ${best.sup.name} (${best.unreserved} unreserved ${best.inv.unit} available, unexpired) ` +
        `using ${best.vehicle.code} (${best.vehicle.type}, cap ${best.vehicle.capacity} ${best.vehicle.capacity_unit}) ` +
        `via ${isIntraZone ? 'local zone transfer on ' : ''}${best.route.name} (${best.route.condition}, ~${best.totalMins}m travel + ${loadBuffer}m load; ETA ${eta.slice(11, 16)}). ` +
        (best.warnings.length > 0 ? `Warnings: ${best.warnings.join(' ')}` : 'No route or stock warnings.');

      checks.push({
        agent: 'Dispatch Agent',
        status: best.warnings.length > 0 ? 'Warning' : 'Passed',
        summary: `Ranked #${idx + 1} (${req.urgency}): Recommending ${best.sup.name} + ${best.vehicle.code} via ${best.route.name}.`,
        details: [
          `Stock verified: ${best.unreserved} ${best.inv.unit} unreserved vs ${req.quantity} requested.`,
          `Vehicle fit: ${best.vehicle.code} capacity ${best.vehicle.capacity} >= ${req.quantity}.`,
          `Assumes ${loadBuffer}m loading turnaround at ${best.sup.name}.`,
        ],
      });

      checks.push({
        agent: 'Audit Agent',
        status: 'Passed',
        summary: 'Proposal logged and awaiting human coordinator approval.',
        details: ['Stock will only be reserved upon coordinator approval.'],
      });

      feasibleCount++;
      drafts.push({
        id: genId('REC'),
        request: req,
        priorityRank: idx + 1,
        feasible: true,
        supplierId: best.sup.id,
        inventoryItemId: best.inv.id,
        vehicleId: best.vehicle.id,
        routeId: best.route.id,
        quantityAllocated: req.quantity,
        travelMins: best.totalMins,
        eta,
        riskWarnings: best.warnings,
        explanation,
        checks,
        status: 'Pending',
      });
    } else {
      // Explain exact blocking cause
      const reasons: string[] = [];
      if (validSupplyCandidates.length === 0) {
        reasons.push(`Insufficient unexpired stock (${supplyRejections.join(' ')})`);
      }
      if (validVehicles.length === 0) {
        reasons.push(`No available vehicle with >= ${req.quantity} capacity (${fleetRejections.slice(0, 2).join(' ')})`);
      }
      if (validSupplyCandidates.length > 0 && validVehicles.length > 0) {
        reasons.push(`All connecting routes are Blocked (${Array.from(new Set(routeNotes)).join(' ')})`);
      }

      const explanation = `No feasible plan: ${reasons.join(' | ')}`;

      checks.push({
        agent: 'Dispatch Agent',
        status: 'Failed',
        summary: 'No feasible delivery plan could satisfy all constraints.',
        details: reasons,
      });

      checks.push({
        agent: 'Audit Agent',
        status: 'Failed',
        summary: 'Blocked request documented for coordinator intervention.',
        details: ['Manual restock, route clearance, or fleet reallocation required.'],
      });

      infeasibleCount++;
      drafts.push({
        id: genId('REC'),
        request: req,
        priorityRank: idx + 1,
        feasible: false,
        supplierId: null,
        inventoryItemId: null,
        vehicleId: null,
        routeId: null,
        quantityAllocated: 0,
        travelMins: null,
        eta: null,
        riskWarnings: reasons,
        explanation,
        checks,
        status: 'Blocked',
      });
    }
  }

  const summary = `Evaluated ${candidateRequests.length} unassigned request(s): ${feasibleCount} feasible recommendation(s), ${infeasibleCount} infeasible / blocked.`;

  db.prepare(
    `INSERT INTO dispatch_plans (id, incident_id, created_at, created_by, summary, situation_brief, total_requests_evaluated, feasible_count, infeasible_count, status, is_simulated)
     VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, 'Generated', 1)`
  ).run(planId, simTime, coordinatorName, summary, situationBrief, candidateRequests.length, feasibleCount, infeasibleCount);

  const insertRec = db.prepare(
    `INSERT INTO recommendations (id, plan_id, request_id, priority_rank, feasible, supplier_id, inventory_item_id, vehicle_id, route_id, quantity_allocated, estimated_travel_mins, estimated_eta, risk_warnings, explanation, checks_json, status, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );

  const updateReqStatus = db.prepare(`UPDATE relief_requests SET status = ? WHERE id = ?`);

  for (const d of drafts) {
    insertRec.run(
      d.id,
      planId,
      d.request.id,
      d.priorityRank,
      d.feasible ? 1 : 0,
      d.supplierId,
      d.inventoryItemId,
      d.vehicleId,
      d.routeId,
      d.quantityAllocated,
      d.travelMins,
      d.eta,
      JSON.stringify(d.riskWarnings),
      d.explanation,
      JSON.stringify(d.checks),
      d.status
    );

    updateReqStatus.run(d.feasible ? 'Proposed' : 'Blocked', d.request.id);

    logActivity(db, {
      eventTime: simTime,
      actor: d.feasible ? 'Dispatch Agent' : 'Audit Agent',
      agentRole: d.feasible ? 'Dispatch Agent' : 'Audit Agent',
      action: d.feasible ? 'Recommendation Proposed' : 'No Feasible Plan',
      requestId: d.request.id,
      explanation: d.explanation,
      outcome: d.feasible ? (d.riskWarnings.length > 0 ? 'Warning' : 'Success') : 'Blocked',
    });
  }

  logActivity(db, {
    eventTime: simTime,
    actor: coordinatorName,
    agentRole: 'Coordinator',
    action: 'Generated Dispatch Plan',
    explanation: summary,
    outcome: infeasibleCount > 0 ? 'Warning' : 'Success',
  });

  const snap = getSnapshot(db);
  return snap.latest_plan!;
}
