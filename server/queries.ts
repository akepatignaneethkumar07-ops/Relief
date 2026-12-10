import type { DatabaseSync } from 'node:sqlite';
import type {
  AffectedZone,
  AgentActivity,
  AgentCheckStep,
  DashboardMetrics,
  Delivery,
  DeliveryEvent,
  DispatchPlan,
  Incident,
  InventoryItem,
  OpsSnapshot,
  Recommendation,
  ReliefRequest,
  RouteRecord,
  Supplier,
  User,
  Vehicle,
  WeatherUpdate,
} from '../shared/types.ts';

export function addMinutesToIso(iso: string, minutesToAdd: number): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return iso;
  }
  const shifted = new Date(dt.getTime() + minutesToAdd * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}T${pad(shifted.getHours())}:${pad(shifted.getMinutes())}:${pad(shifted.getSeconds())}`;
}

export function computeStockState(
  item: Pick<InventoryItem, 'available_quantity' | 'reserved_quantity' | 'low_stock_threshold' | 'expiry_date'> & {
    supplier_status?: string;
  },
  simulatedTime: string
): InventoryItem['stock_state'] {
  const simDate = simulatedTime.slice(0, 10);
  if (item.expiry_date && item.expiry_date <= simDate) {
    return 'Expired';
  }
  const unreserved = Math.max(0, item.available_quantity - item.reserved_quantity);
  if (item.supplier_status === 'Closed' || item.available_quantity === 0) {
    return 'Unavailable';
  }
  if (unreserved === 0 && item.reserved_quantity > 0) {
    return 'Reserved';
  }
  if (unreserved <= item.low_stock_threshold) {
    return 'Low';
  }
  return 'Available';
}

export function getSnapshot(db: DatabaseSync): OpsSnapshot {
  const users = db.prepare('SELECT * FROM users ORDER BY id ASC').all() as unknown as User[];
  const incident = db.prepare('SELECT * FROM incidents LIMIT 1').get() as unknown as Incident;
  const zones = db.prepare('SELECT * FROM affected_zones ORDER BY name ASC').all() as unknown as AffectedZone[];

  const requests = db
    .prepare(
      `SELECT r.*, z.name AS zone_name
       FROM relief_requests r
       LEFT JOIN affected_zones z ON z.id = r.zone_id
       ORDER BY
         CASE r.urgency WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 ELSE 3 END,
         r.required_by ASC,
         r.created_at ASC`
    )
    .all() as unknown as ReliefRequest[];

  const suppliers = db
    .prepare(
      `SELECT s.*, z.name AS zone_name
       FROM suppliers s
       LEFT JOIN affected_zones z ON z.id = s.zone_id
       ORDER BY s.id ASC`
    )
    .all() as unknown as Supplier[];

  const rawInventory = db
    .prepare(
      `SELECT i.*, s.name AS supplier_name, s.operating_status AS supplier_status, s.zone_id AS supplier_zone_id
       FROM inventory_items i
       JOIN suppliers s ON s.id = i.supplier_id
       ORDER BY i.category ASC, i.item_name ASC, i.id ASC`
    )
    .all() as unknown as InventoryItem[];

  const inventory: InventoryItem[] = rawInventory.map((item) => ({
    ...item,
    unreserved_quantity: Math.max(0, item.available_quantity - item.reserved_quantity),
    stock_state: computeStockState(item, incident.simulated_time),
  }));

  const vehicles = db
    .prepare(
      `SELECT v.*, z.name AS current_zone_name
       FROM vehicles v
       LEFT JOIN affected_zones z ON z.id = v.current_zone_id
       ORDER BY v.code ASC`
    )
    .all() as unknown as Vehicle[];

  const routes = db.prepare('SELECT * FROM routes ORDER BY id ASC').all() as unknown as RouteRecord[];

  const weather = db
    .prepare('SELECT * FROM weather_updates ORDER BY timestamp DESC, id DESC')
    .all() as unknown as WeatherUpdate[];

  const deliveryEvents = db
    .prepare('SELECT * FROM delivery_events ORDER BY event_time DESC, id DESC')
    .all() as unknown as DeliveryEvent[];

  const eventsByDelivery = new Map<string, DeliveryEvent[]>();
  for (const ev of deliveryEvents) {
    const arr = eventsByDelivery.get(ev.delivery_id) ?? [];
    arr.push(ev);
    eventsByDelivery.set(ev.delivery_id, arr);
  }

  const rawDeliveries = db
    .prepare(
      `SELECT d.*,
              r.item_name AS request_item_name,
              r.urgency AS request_urgency,
              r.destination_name AS destination_name,
              z.name AS destination_zone_name,
              s.name AS supplier_name,
              v.code AS vehicle_code,
              v.type AS vehicle_type,
              v.driver_name AS driver_name,
              v.driver_contact AS driver_contact,
              rt.name AS route_name,
              rt.condition AS route_condition
       FROM deliveries d
       JOIN relief_requests r ON r.id = d.request_id
       LEFT JOIN affected_zones z ON z.id = r.zone_id
       JOIN suppliers s ON s.id = d.supplier_id
       JOIN vehicles v ON v.id = d.vehicle_id
       JOIN routes rt ON rt.id = d.route_id
       ORDER BY d.created_at DESC, d.id DESC`
    )
    .all() as unknown as Delivery[];

  const deliveries: Delivery[] = rawDeliveries.map((d) => ({
    ...d,
    events: eventsByDelivery.get(d.id) ?? [],
  }));

  const latestPlanRow = db
    .prepare('SELECT * FROM dispatch_plans ORDER BY created_at DESC, id DESC LIMIT 1')
    .get() as Record<string, unknown> | undefined;

  const requestMap = new Map(requests.map((r) => [r.id, r]));
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));
  const invMap = new Map(inventory.map((i) => [i.id, i]));
  const vehMap = new Map(vehicles.map((v) => [v.id, v]));
  const routeMap = new Map(routes.map((rt) => [rt.id, rt]));

  let latest_plan: DispatchPlan | null = null;
  let recommendations: Recommendation[] = [];

  if (latestPlanRow) {
    const recRows = db
      .prepare('SELECT * FROM recommendations WHERE plan_id = ? ORDER BY priority_rank ASC')
      .all(String(latestPlanRow.id)) as Array<Record<string, unknown>>;

    recommendations = recRows.map((row) => {
      let riskWarnings: string[] = [];
      let checks: AgentCheckStep[] = [];
      try {
        riskWarnings = JSON.parse(String(row.risk_warnings || '[]'));
      } catch {
        riskWarnings = [];
      }
      try {
        checks = JSON.parse(String(row.checks_json || '[]'));
      } catch {
        checks = [];
      }
      const reqId = String(row.request_id);
      const supId = row.supplier_id ? String(row.supplier_id) : null;
      const invId = row.inventory_item_id ? String(row.inventory_item_id) : null;
      const vehId = row.vehicle_id ? String(row.vehicle_id) : null;
      const rteId = row.route_id ? String(row.route_id) : null;

      return {
        id: String(row.id),
        plan_id: String(row.plan_id),
        request_id: reqId,
        priority_rank: Number(row.priority_rank),
        feasible: Boolean(row.feasible),
        supplier_id: supId,
        inventory_item_id: invId,
        vehicle_id: vehId,
        route_id: rteId,
        quantity_allocated: Number(row.quantity_allocated),
        estimated_travel_mins: row.estimated_travel_mins != null ? Number(row.estimated_travel_mins) : null,
        estimated_eta: row.estimated_eta ? String(row.estimated_eta) : null,
        risk_warnings: riskWarnings,
        explanation: String(row.explanation),
        checks,
        status: row.status as Recommendation['status'],
        decision_by: row.decision_by ? String(row.decision_by) : null,
        decision_at: row.decision_at ? String(row.decision_at) : null,
        decision_notes: row.decision_notes ? String(row.decision_notes) : null,
        is_simulated: Number(row.is_simulated ?? 1),
        request: requestMap.get(reqId),
        supplier: supId ? supplierMap.get(supId) ?? null : null,
        inventory_item: invId ? invMap.get(invId) ?? null : null,
        vehicle: vehId ? vehMap.get(vehId) ?? null : null,
        route: rteId ? routeMap.get(rteId) ?? null : null,
      };
    });

    latest_plan = {
      id: String(latestPlanRow.id),
      incident_id: String(latestPlanRow.incident_id),
      created_at: String(latestPlanRow.created_at),
      created_by: String(latestPlanRow.created_by),
      summary: String(latestPlanRow.summary),
      situation_brief: String(latestPlanRow.situation_brief),
      total_requests_evaluated: Number(latestPlanRow.total_requests_evaluated),
      feasible_count: Number(latestPlanRow.feasible_count),
      infeasible_count: Number(latestPlanRow.infeasible_count),
      status: latestPlanRow.status as DispatchPlan['status'],
      is_simulated: Number(latestPlanRow.is_simulated ?? 1),
      recommendations,
    };
  }

  const activities = db
    .prepare('SELECT * FROM agent_activity ORDER BY event_time DESC, id DESC LIMIT 120')
    .all() as unknown as AgentActivity[];

  const openStatuses = new Set(['New', 'Planning', 'Proposed', 'Approved', 'In Transit', 'Blocked']);
  const activeDeliveryStatuses = new Set(['Proposed', 'Approved', 'Picked Up', 'In Transit', 'Delayed']);

  const metrics: DashboardMetrics = {
    open_requests: requests.filter((r) => openStatuses.has(r.status)).length,
    critical_requests: requests.filter((r) => r.urgency === 'Critical' && openStatuses.has(r.status)).length,
    available_vehicles: vehicles.filter((v) => v.status === 'Available').length,
    active_deliveries: deliveries.filter((d) => activeDeliveryStatuses.has(d.status)).length,
    delayed_deliveries: deliveries.filter((d) => d.status === 'Delayed').length,
    low_stock_items: inventory.filter((i) => i.stock_state === 'Low' || i.stock_state === 'Expired').length,
  };

  return {
    users,
    incident,
    zones,
    requests,
    suppliers,
    inventory,
    vehicles,
    routes,
    weather,
    latest_plan,
    recommendations,
    deliveries,
    activities,
    metrics,
  };
}
