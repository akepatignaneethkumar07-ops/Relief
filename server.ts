import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { generateDispatchPlan, logActivity } from './server/agentEngine.ts';
import { getDb, resetDemoData } from './server/db.ts';
import { addMinutesToIso, getSnapshot } from './server/queries.ts';
import type { DeliveryStatus, RouteCondition, UrgencyLevel } from './shared/types.ts';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${Date.now().toString().slice(-4)}${rand}`;
}

function getActor(req: express.Request): { role: 'Coordinator' | 'Viewer'; name: string } {
  const rawRole = String(req.header('x-user-role') || 'Coordinator');
  const name = String(req.header('x-user-name') || (rawRole === 'Viewer' ? 'Marcus Reed' : 'Elena Vance'));
  return {
    role: rawRole === 'Viewer' ? 'Viewer' : 'Coordinator',
    name,
  };
}

function requireCoordinator(req: express.Request, res: express.Response): { role: 'Coordinator'; name: string } | null {
  const actor = getActor(req);
  if (actor.role !== 'Coordinator') {
    res.status(403).json({
      error: 'Viewer role is read-only. Switch to Coordinator to perform operational changes.',
    });
    return null;
  }
  return { role: 'Coordinator', name: actor.name };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const db = getDb();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', simulated: true });
  });

  app.get('/api/snapshot', (_req, res) => {
    try {
      res.json(getSnapshot(db));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load snapshot' });
    }
  });

  // Relief Requests
  app.post('/api/requests', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const {
      item_category,
      item_name,
      quantity,
      unit,
      urgency,
      destination_name,
      zone_id,
      contact_name,
      contact_phone,
      notes,
      required_by,
    } = req.body ?? {};

    if (!item_category || !item_name?.trim() || !unit?.trim() || !destination_name?.trim() || !zone_id || !contact_name?.trim() || !contact_phone?.trim() || !required_by) {
      res.status(400).json({ error: 'All required fields including item, destination, zone, contact, and required-by time must be provided.' });
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Quantity must be a positive number.' });
      return;
    }
    if (String(contact_phone).trim().length < 7) {
      res.status(400).json({ error: 'Contact phone number appears incomplete.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const id = genId('REQ');

    db.prepare(
      `INSERT INTO relief_requests (id, incident_id, item_category, item_name, quantity, unit, urgency, destination_name, zone_id, contact_name, contact_phone, notes, required_by, created_at, status, assigned_delivery_id, is_simulated)
       VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', NULL, 1)`
    ).run(
      id,
      item_category,
      String(item_name).trim(),
      Math.round(qty),
      String(unit).trim(),
      (urgency as UrgencyLevel) || 'Normal',
      String(destination_name).trim(),
      zone_id,
      String(contact_name).trim(),
      String(contact_phone).trim(),
      String(notes ?? '').trim(),
      required_by,
      incident.simulated_time
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Request Created',
      requestId: id,
      explanation: `Created ${urgency} request for ${Math.round(qty)} ${String(unit).trim()} ${String(item_name).trim()} at ${String(destination_name).trim()}.`,
      outcome: 'Info',
    });

    res.status(201).json({ id, snapshot: getSnapshot(db) });
  });

  app.patch('/api/requests/:id', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM relief_requests WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }

    const {
      item_category,
      item_name,
      quantity,
      unit,
      urgency,
      destination_name,
      zone_id,
      contact_name,
      contact_phone,
      notes,
      required_by,
      status,
    } = req.body ?? {};

    const qty = Number(quantity ?? existing.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Quantity must be greater than zero.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };

    db.prepare(
      `UPDATE relief_requests
       SET item_category = ?, item_name = ?, quantity = ?, unit = ?, urgency = ?,
           destination_name = ?, zone_id = ?, contact_name = ?, contact_phone = ?,
           notes = ?, required_by = ?, status = ?
       WHERE id = ?`
    ).run(
      item_category ?? existing.item_category,
      String(item_name ?? existing.item_name).trim(),
      Math.round(qty),
      String(unit ?? existing.unit).trim(),
      urgency ?? existing.urgency,
      String(destination_name ?? existing.destination_name).trim(),
      zone_id ?? existing.zone_id,
      String(contact_name ?? existing.contact_name).trim(),
      String(contact_phone ?? existing.contact_phone).trim(),
      String(notes ?? existing.notes).trim(),
      required_by ?? existing.required_by,
      status ?? existing.status,
      req.params.id
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Request Updated',
      requestId: req.params.id,
      explanation: `Updated request ${req.params.id} (${String(item_name ?? existing.item_name)}, ${Math.round(qty)} ${String(unit ?? existing.unit)}, ${urgency ?? existing.urgency}).`,
      outcome: 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  // Suppliers & Inventory
  app.post('/api/suppliers', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const { name, zone_id, region, contact_name, contact_details, operating_status, notes } = req.body ?? {};
    if (!name?.trim() || !zone_id || !contact_name?.trim() || !contact_details?.trim()) {
      res.status(400).json({ error: 'Supplier name, zone, and contact details are required.' });
      return;
    }

    const zone = db.prepare('SELECT map_x, map_y FROM affected_zones WHERE id = ?').get(zone_id) as { map_x: number; map_y: number } | undefined;
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const id = genId('SUP');

    db.prepare(
      `INSERT INTO suppliers (id, name, zone_id, region, contact_name, contact_details, operating_status, last_confirmed_at, notes, map_x, map_y, is_simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      String(name).trim(),
      zone_id,
      String(region ?? 'Riverbend Basin').trim(),
      String(contact_name).trim(),
      String(contact_details).trim(),
      operating_status ?? 'Operational',
      incident.simulated_time,
      String(notes ?? '').trim(),
      (zone?.map_x ?? 300) + 25,
      (zone?.map_y ?? 200) + 25
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Supplier Added',
      explanation: `Added supplier ${String(name).trim()} (${operating_status ?? 'Operational'}).`,
      outcome: 'Info',
    });

    res.status(201).json({ id, snapshot: getSnapshot(db) });
  });

  app.patch('/api/suppliers/:id', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }

    const { operating_status, contact_name, contact_details, notes } = req.body ?? {};
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };

    db.prepare(
      `UPDATE suppliers SET operating_status = ?, contact_name = ?, contact_details = ?, notes = ?, last_confirmed_at = ? WHERE id = ?`
    ).run(
      operating_status ?? existing.operating_status,
      contact_name ?? existing.contact_name,
      contact_details ?? existing.contact_details,
      notes ?? existing.notes,
      incident.simulated_time,
      req.params.id
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Supplier Updated',
      explanation: `Updated ${String(existing.name)} operating status to ${operating_status ?? existing.operating_status}.`,
      outcome: operating_status === 'Closed' ? 'Warning' : 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  app.post('/api/inventory', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const { supplier_id, item_name, category, available_quantity, unit, expiry_date, low_stock_threshold } = req.body ?? {};
    const qty = Number(available_quantity);
    if (!supplier_id || !item_name?.trim() || !category || !unit?.trim() || !Number.isFinite(qty) || qty < 0) {
      res.status(400).json({ error: 'Valid supplier, item name, category, unit, and non-negative quantity are required.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const id = genId('INV');

    db.prepare(
      `INSERT INTO inventory_items (id, supplier_id, item_name, category, available_quantity, reserved_quantity, unit, expiry_date, low_stock_threshold, last_updated, is_simulated)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 1)`
    ).run(
      id,
      supplier_id,
      String(item_name).trim(),
      category,
      Math.round(qty),
      String(unit).trim(),
      expiry_date ? String(expiry_date).trim() : null,
      Math.max(0, Number(low_stock_threshold ?? 50)),
      incident.simulated_time
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Inventory Added',
      explanation: `Added ${Math.round(qty)} ${String(unit).trim()} of ${String(item_name).trim()} to supplier ${supplier_id}.`,
      outcome: 'Success',
    });

    res.status(201).json({ id, snapshot: getSnapshot(db) });
  });

  app.patch('/api/inventory/:id', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }

    const nextAvailable = req.body.available_quantity !== undefined ? Number(req.body.available_quantity) : Number(existing.available_quantity);
    const reserved = Number(existing.reserved_quantity);
    if (!Number.isFinite(nextAvailable) || nextAvailable < 0) {
      res.status(400).json({ error: 'Inventory quantity cannot be negative.' });
      return;
    }
    if (nextAvailable < reserved) {
      res.status(400).json({ error: `Cannot reduce available stock below currently reserved quantity (${reserved}).` });
      return;
    }

    const threshold = req.body.low_stock_threshold !== undefined ? Math.max(0, Number(req.body.low_stock_threshold)) : Number(existing.low_stock_threshold);
    const expiryDate = req.body.expiry_date !== undefined ? (req.body.expiry_date || null) : existing.expiry_date;
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };

    db.prepare(
      `UPDATE inventory_items SET available_quantity = ?, low_stock_threshold = ?, expiry_date = ?, last_updated = ? WHERE id = ?`
    ).run(Math.round(nextAvailable), threshold, expiryDate, incident.simulated_time, req.params.id);

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Inventory Updated',
      explanation: `Updated ${String(existing.item_name)} (${req.params.id}) available stock to ${Math.round(nextAvailable)} ${String(existing.unit)} (reserved: ${reserved}).`,
      outcome: 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  // Vehicles & Routes
  app.post('/api/vehicles', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const { code, type, capacity, capacity_unit, current_zone_id, current_location_label, driver_name, driver_contact, notes } = req.body ?? {};
    const cap = Number(capacity);
    if (!code?.trim() || !type?.trim() || !Number.isFinite(cap) || cap <= 0 || !current_zone_id || !driver_name?.trim()) {
      res.status(400).json({ error: 'Vehicle code, type, positive capacity, zone, and driver name are required.' });
      return;
    }

    const zone = db.prepare('SELECT map_x, map_y FROM affected_zones WHERE id = ?').get(current_zone_id) as { map_x: number; map_y: number } | undefined;
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const id = genId('VEH');

    db.prepare(
      `INSERT INTO vehicles (id, code, type, capacity, capacity_unit, current_zone_id, current_location_label, status, last_location_update, driver_name, driver_contact, notes, map_x, map_y, is_simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Available', ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      String(code).trim().toUpperCase(),
      String(type).trim(),
      Math.round(cap),
      String(capacity_unit ?? 'units').trim(),
      current_zone_id,
      String(current_location_label ?? 'Staging Yard').trim(),
      incident.simulated_time,
      String(driver_name).trim(),
      String(driver_contact ?? 'N/A').trim(),
      String(notes ?? '').trim(),
      (zone?.map_x ?? 250) - 20,
      (zone?.map_y ?? 200) - 20
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Vehicle Added',
      explanation: `Registered vehicle ${String(code).trim().toUpperCase()} (${String(type).trim()}, capacity ${Math.round(cap)}).`,
      outcome: 'Success',
    });

    res.status(201).json({ id, snapshot: getSnapshot(db) });
  });

  app.patch('/api/vehicles/:id', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }

    const { status, current_zone_id, current_location_label, driver_name, driver_contact, notes } = req.body ?? {};
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };

    db.prepare(
      `UPDATE vehicles
       SET status = ?, current_zone_id = ?, current_location_label = ?, driver_name = ?, driver_contact = ?, notes = ?, last_location_update = ?
       WHERE id = ?`
    ).run(
      status ?? existing.status,
      current_zone_id ?? existing.current_zone_id,
      current_location_label ?? existing.current_location_label,
      driver_name ?? existing.driver_name,
      driver_contact ?? existing.driver_contact,
      notes ?? existing.notes,
      incident.simulated_time,
      req.params.id
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Vehicle Updated',
      explanation: `Updated vehicle ${String(existing.code)} status to ${status ?? existing.status}.`,
      outcome: status === 'Maintenance' || status === 'Offline' ? 'Warning' : 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  app.patch('/api/routes/:id', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM routes WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Route not found.' });
      return;
    }

    const { condition, risk_reason, estimated_travel_mins } = req.body ?? {};
    const nextCond = (condition ?? existing.condition) as RouteCondition;
    const nextMins = estimated_travel_mins !== undefined ? Math.max(1, Number(estimated_travel_mins)) : Number(existing.estimated_travel_mins);
    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };

    db.prepare(
      `UPDATE routes SET condition = ?, risk_reason = ?, estimated_travel_mins = ?, last_assessed_at = ? WHERE id = ?`
    ).run(nextCond, String(risk_reason ?? existing.risk_reason).trim(), Math.round(nextMins), incident.simulated_time, req.params.id);

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Route Agent',
      action: 'Route Condition Updated',
      explanation: `Route ${String(existing.name)} changed to ${nextCond}: ${String(risk_reason ?? existing.risk_reason).trim()}`,
      outcome: nextCond === 'Blocked' ? 'Blocked' : nextCond === 'Caution' ? 'Warning' : 'Success',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  // Dispatch Generation & Recommendation Decisions
  app.post('/api/dispatch/generate', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    try {
      const plan = generateDispatchPlan(db, actor.name);
      res.json({ plan, snapshot: getSnapshot(db) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate dispatch plan' });
    }
  });

  app.post('/api/recommendations/:id/approve', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const rec = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!rec) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    if (!rec.feasible || rec.status !== 'Pending') {
      res.status(400).json({ error: 'Only pending feasible recommendations can be approved.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const simTime = incident.simulated_time;
    const simDate = simTime.slice(0, 10);

    try {
      db.exec('BEGIN;');

      const inv = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(String(rec.inventory_item_id)) as Record<string, unknown> | undefined;
      const veh = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(String(rec.vehicle_id)) as Record<string, unknown> | undefined;
      const route = db.prepare('SELECT * FROM routes WHERE id = ?').get(String(rec.route_id)) as Record<string, unknown> | undefined;
      const reqRow = db.prepare('SELECT * FROM relief_requests WHERE id = ?').get(String(rec.request_id)) as Record<string, unknown> | undefined;
      const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(String(rec.supplier_id)) as Record<string, unknown> | undefined;

      if (!inv || !veh || !route || !reqRow || !sup) {
        throw new Error('Linked supplier, inventory, vehicle, route, or request record no longer exists.');
      }

      const qty = Number(rec.quantity_allocated);
      const unreserved = Number(inv.available_quantity) - Number(inv.reserved_quantity);
      if (unreserved < qty) {
        throw new Error(`Insufficient unreserved inventory (${unreserved} available vs ${qty} needed). Regenerate dispatch plan.`);
      }
      if (inv.expiry_date && String(inv.expiry_date) <= simDate) {
        throw new Error(`Inventory batch expired on ${String(inv.expiry_date)}.`);
      }
      if (veh.status !== 'Available') {
        throw new Error(`Vehicle ${String(veh.code)} is currently ${String(veh.status)}. Regenerate dispatch plan.`);
      }
      if (route.condition === 'Blocked') {
        throw new Error(`Route ${String(route.name)} is now Blocked. Regenerate dispatch plan.`);
      }
      if (reqRow.assigned_delivery_id) {
        throw new Error(`Request ${String(reqRow.id)} already has an assigned delivery.`);
      }

      const deliveryId = genId('DEL');
      const estDeparture = addMinutesToIso(simTime, 15);
      const estArrival = String(rec.estimated_eta || addMinutesToIso(simTime, Number(rec.estimated_travel_mins || 30) + 15));

      // 1. Reserve stock
      db.prepare('UPDATE inventory_items SET reserved_quantity = reserved_quantity + ?, last_updated = ? WHERE id = ?').run(
        qty,
        simTime,
        String(inv.id)
      );

      // 2. Assign vehicle
      db.prepare('UPDATE vehicles SET status = ?, last_location_update = ? WHERE id = ?').run('Assigned', simTime, String(veh.id));

      // 3. Create delivery
      db.prepare(
        `INSERT INTO deliveries (id, incident_id, request_id, recommendation_id, supplier_id, inventory_item_id, vehicle_id, route_id, quantity, unit, estimated_departure, estimated_arrival, status, approval_status, approved_by, approved_at, status_notes, created_at, updated_at, is_simulated)
         VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Approved', ?, ?, ?, ?, ?, 1)`
      ).run(
        deliveryId,
        String(reqRow.id),
        String(rec.id),
        String(sup.id),
        String(inv.id),
        String(veh.id),
        String(route.id),
        qty,
        String(inv.unit),
        estDeparture,
        estArrival,
        actor.name,
        simTime,
        `Approved dispatch from ${String(sup.name)} via ${String(veh.code)} on ${String(route.name)}.`,
        simTime,
        simTime
      );

      // 4. Add initial delivery events
      db.prepare(
        `INSERT INTO delivery_events (id, delivery_id, event_time, actor, previous_status, new_status, notes, is_simulated)
         VALUES (?, ?, ?, ?, 'Proposed', 'Approved', ?, 1)`
      ).run(genId('EVT'), deliveryId, simTime, `${actor.name} (Coordinator)`, `Reserved ${qty} ${String(inv.unit)} at ${String(sup.name)} and assigned ${String(veh.code)}.`);

      // 5. Update request and recommendation
      db.prepare(`UPDATE relief_requests SET status = 'Approved', assigned_delivery_id = ? WHERE id = ?`).run(deliveryId, String(reqRow.id));
      db.prepare(`UPDATE recommendations SET status = 'Approved', decision_by = ?, decision_at = ?, decision_notes = ? WHERE id = ?`).run(
        actor.name,
        simTime,
        String(req.body?.notes ?? 'Approved for dispatch.'),
        String(rec.id)
      );

      // 6. Log audit activity
      logActivity(db, {
        eventTime: simTime,
        actor: actor.name,
        agentRole: 'Coordinator',
        action: 'Delivery Plan Approved',
        requestId: String(reqRow.id),
        deliveryId,
        explanation: `Approved ${deliveryId}: reserved ${qty} ${String(inv.unit)} ${String(inv.item_name)} from ${String(sup.name)}, assigned ${String(veh.code)} via ${String(route.name)}.`,
        outcome: 'Success',
      });

      db.exec('COMMIT;');
      res.json({ deliveryId, snapshot: getSnapshot(db) });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(409).json({ error: err instanceof Error ? err.message : 'Approval conflict' });
    }
  });

  app.post('/api/recommendations/:id/reject', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const rec = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!rec) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const reason = String(req.body?.notes ?? 'Rejected by coordinator for manual replanning.').trim();

    db.prepare(`UPDATE recommendations SET status = 'Rejected', decision_by = ?, decision_at = ?, decision_notes = ? WHERE id = ?`).run(
      actor.name,
      incident.simulated_time,
      reason,
      req.params.id
    );
    db.prepare(`UPDATE relief_requests SET status = 'New' WHERE id = ? AND assigned_delivery_id IS NULL`).run(String(rec.request_id));

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Recommendation Rejected',
      requestId: String(rec.request_id),
      explanation: `Rejected recommendation ${req.params.id}: ${reason}`,
      outcome: 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  // Delivery Control Tower status updates
  app.patch('/api/deliveries/:id/status', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const nextStatus = req.body?.status as DeliveryStatus | undefined;
    const notes = String(req.body?.notes ?? '').trim();
    const validStatuses: DeliveryStatus[] = ['Approved', 'Picked Up', 'In Transit', 'Delivered', 'Delayed', 'Cancelled'];
    if (!nextStatus || !validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Valid target delivery status is required.' });
      return;
    }

    const delivery = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!delivery) {
      res.status(404).json({ error: 'Delivery not found.' });
      return;
    }
    if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
      res.status(400).json({ error: `Delivery ${req.params.id} is already ${String(delivery.status)} and cannot be modified.` });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const simTime = incident.simulated_time;
    const prevStatus = String(delivery.status);
    const qty = Number(delivery.quantity);

    try {
      db.exec('BEGIN;');

      const reqRow = db.prepare('SELECT zone_id, destination_name FROM relief_requests WHERE id = ?').get(String(delivery.request_id)) as {
        zone_id: string;
        destination_name: string;
      };

      if (nextStatus === 'Delivered') {
        db.prepare(
          `UPDATE inventory_items
           SET available_quantity = MAX(0, available_quantity - ?),
               reserved_quantity = MAX(0, reserved_quantity - ?),
               last_updated = ?
           WHERE id = ?`
        ).run(qty, qty, simTime, String(delivery.inventory_item_id));

        db.prepare(
          `UPDATE vehicles
           SET status = 'Available', current_zone_id = ?, current_location_label = ?, last_location_update = ?
           WHERE id = ?`
        ).run(reqRow.zone_id, `Completed drop at ${reqRow.destination_name}`, simTime, String(delivery.vehicle_id));

        db.prepare(`UPDATE relief_requests SET status = 'Fulfilled' WHERE id = ?`).run(String(delivery.request_id));
      } else if (nextStatus === 'Cancelled') {
        db.prepare(
          `UPDATE inventory_items
           SET reserved_quantity = MAX(0, reserved_quantity - ?),
               last_updated = ?
           WHERE id = ?`
        ).run(qty, simTime, String(delivery.inventory_item_id));

        db.prepare(`UPDATE vehicles SET status = 'Available', last_location_update = ? WHERE id = ?`).run(simTime, String(delivery.vehicle_id));
        db.prepare(`UPDATE relief_requests SET status = 'New', assigned_delivery_id = NULL WHERE id = ?`).run(String(delivery.request_id));
      } else if (nextStatus === 'Picked Up' || nextStatus === 'In Transit' || nextStatus === 'Delayed') {
        db.prepare(`UPDATE vehicles SET status = 'In Transit', last_location_update = ? WHERE id = ?`).run(simTime, String(delivery.vehicle_id));
        db.prepare(`UPDATE relief_requests SET status = 'In Transit' WHERE id = ?`).run(String(delivery.request_id));
      }

      const nextEta =
        nextStatus === 'Delayed' ? addMinutesToIso(String(delivery.estimated_arrival), 25) : String(delivery.estimated_arrival);

      db.prepare(
        `UPDATE deliveries
         SET status = ?,
             approval_status = ?,
             estimated_arrival = ?,
             status_notes = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(
        nextStatus,
        nextStatus === 'Cancelled' ? 'Cancelled' : 'Approved',
        nextEta,
        notes || `Status updated to ${nextStatus}.`,
        simTime,
        req.params.id
      );

      db.prepare(
        `INSERT INTO delivery_events (id, delivery_id, event_time, actor, previous_status, new_status, notes, is_simulated)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(genId('EVT'), req.params.id, simTime, `${actor.name} (Coordinator)`, prevStatus, nextStatus, notes || `Transitioned ${prevStatus} → ${nextStatus}.`);

      logActivity(db, {
        eventTime: simTime,
        actor: actor.name,
        agentRole: 'Coordinator',
        action: `Delivery ${nextStatus}`,
        requestId: String(delivery.request_id),
        deliveryId: req.params.id,
        explanation:
          nextStatus === 'Cancelled'
            ? `Cancelled ${req.params.id}. Released ${qty} ${String(delivery.unit)} reservation, freed vehicle, and reopened ${String(delivery.request_id)}.`
            : `Updated ${req.params.id} from ${prevStatus} to ${nextStatus}.${notes ? ` Note: ${notes}` : ''}`,
        outcome: nextStatus === 'Delayed' ? 'Warning' : nextStatus === 'Cancelled' ? 'Blocked' : 'Success',
      });

      db.exec('COMMIT;');
      res.json({ snapshot: getSnapshot(db) });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update delivery status' });
    }
  });

  // Demo Settings & Simulations
  app.patch('/api/incident', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const existing = db.prepare('SELECT * FROM incidents LIMIT 1').get() as Record<string, unknown>;
    const { name, type, severity, region, description, simulated_time } = req.body ?? {};
    const nextSimTime = String(simulated_time ?? existing.simulated_time);

    db.prepare(
      `UPDATE incidents
       SET name = ?, type = ?, severity = ?, region = ?, description = ?, simulated_time = ?, last_updated = ?
       WHERE id = ?`
    ).run(
      name ?? existing.name,
      type ?? existing.type,
      severity ?? existing.severity,
      region ?? existing.region,
      description ?? existing.description,
      nextSimTime,
      nextSimTime,
      String(existing.id)
    );

    logActivity(db, {
      eventTime: nextSimTime,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Incident Settings Updated',
      explanation: `Updated incident configuration (${severity ?? existing.severity} ${type ?? existing.type}, simulated time ${nextSimTime.replace('T', ' ').slice(0, 16)}).`,
      outcome: 'Info',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  app.post('/api/weather', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const { condition, forecast, alert_level, precipitation_mm_hr, wind_kph, notes } = req.body ?? {};
    if (!condition?.trim() || !forecast?.trim()) {
      res.status(400).json({ error: 'Weather condition and forecast are required.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const id = genId('WTH');

    db.prepare(
      `INSERT INTO weather_updates (id, incident_id, condition, forecast, alert_level, precipitation_mm_hr, wind_kph, timestamp, notes, is_simulated)
       VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      String(condition).trim(),
      String(forecast).trim(),
      alert_level ?? 'Advisory',
      Math.max(0, Number(precipitation_mm_hr ?? 0)),
      Math.max(0, Number(wind_kph ?? 0)),
      incident.simulated_time,
      String(notes ?? 'Simulated operator weather injection.').trim()
    );

    logActivity(db, {
      eventTime: incident.simulated_time,
      actor: 'Situation Agent',
      agentRole: 'Situation Agent',
      action: 'Simulated Weather Update',
      explanation: `[${alert_level ?? 'Advisory'}] ${String(condition).trim()} — ${String(forecast).trim()}`,
      outcome: alert_level === 'Warning' || alert_level === 'Watch' ? 'Warning' : 'Info',
    });

    res.status(201).json({ id, snapshot: getSnapshot(db) });
  });

  app.post('/api/demo/simulate-delay', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    const { delivery_id, delay_minutes, reason } = req.body ?? {};
    const mins = Math.max(5, Number(delay_minutes ?? 30));
    const delivery = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(delivery_id) as Record<string, unknown> | undefined;

    if (!delivery) {
      res.status(404).json({ error: 'Select an active delivery to simulate a delay.' });
      return;
    }
    if (delivery.status === 'Delivered' || delivery.status === 'Cancelled') {
      res.status(400).json({ error: 'Cannot delay a completed or cancelled delivery.' });
      return;
    }

    const incident = db.prepare('SELECT simulated_time FROM incidents LIMIT 1').get() as { simulated_time: string };
    const simTime = incident.simulated_time;
    const prevStatus = String(delivery.status);
    const newEta = addMinutesToIso(String(delivery.estimated_arrival), mins);
    const delayNote = String(reason ?? `Simulated traffic/weather hold (+${mins} min).`).trim();

    db.prepare(`UPDATE deliveries SET status = 'Delayed', estimated_arrival = ?, status_notes = ?, updated_at = ? WHERE id = ?`).run(
      newEta,
      delayNote,
      simTime,
      delivery_id
    );
    db.prepare(
      `INSERT INTO delivery_events (id, delivery_id, event_time, actor, previous_status, new_status, notes, is_simulated)
       VALUES (?, ?, ?, ?, ?, 'Delayed', ?, 1)`
    ).run(genId('EVT'), delivery_id, simTime, `${actor.name} (Demo Sim)`, prevStatus, delayNote);

    logActivity(db, {
      eventTime: simTime,
      actor: actor.name,
      agentRole: 'Coordinator',
      action: 'Simulated Vehicle Delay',
      requestId: String(delivery.request_id),
      deliveryId: String(delivery_id),
      explanation: `Simulated +${mins}m delay on ${String(delivery_id)} (new ETA ${newEta.slice(11, 16)}): ${delayNote}`,
      outcome: 'Warning',
    });

    res.json({ snapshot: getSnapshot(db) });
  });

  app.post('/api/demo/reset', (req, res) => {
    const actor = requireCoordinator(req, res);
    if (!actor) return;

    resetDemoData(db);
    res.json({ snapshot: getSnapshot(db) });
  });

  // Vite middleware in dev, static dist in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ReliefLink Swarm server running on http://0.0.0.0:${port}`);
  });
}

startServer();
