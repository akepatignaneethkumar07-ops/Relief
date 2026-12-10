import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = path.resolve(process.cwd(), 'relieflink.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initSchema(dbInstance);
    const countRow = dbInstance.prepare('SELECT COUNT(*) AS cnt FROM incidents').get();
    if (!countRow || Number(countRow.cnt) === 0) {
      seedDemoData(dbInstance);
    }
  }
  return dbInstance;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Coordinator', 'Viewer')),
      title TEXT NOT NULL,
      email TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      region TEXT NOT NULL,
      description TEXT NOT NULL,
      simulated_time TEXT NOT NULL,
      last_updated TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS affected_zones (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id),
      name TEXT NOT NULL,
      population_affected INTEGER NOT NULL,
      access_status TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      map_x INTEGER NOT NULL,
      map_y INTEGER NOT NULL,
      notes TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone_id TEXT NOT NULL REFERENCES affected_zones(id),
      region TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_details TEXT NOT NULL,
      operating_status TEXT NOT NULL CHECK(operating_status IN ('Operational', 'Limited', 'Closed')),
      last_confirmed_at TEXT NOT NULL,
      notes TEXT NOT NULL,
      map_x INTEGER NOT NULL,
      map_y INTEGER NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id),
      item_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Water', 'Food', 'Medical', 'Shelter', 'Hygiene', 'Other')),
      available_quantity INTEGER NOT NULL CHECK(available_quantity >= 0),
      reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK(reserved_quantity >= 0),
      unit TEXT NOT NULL,
      expiry_date TEXT,
      low_stock_threshold INTEGER NOT NULL DEFAULT 50,
      last_updated TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK(capacity > 0),
      capacity_unit TEXT NOT NULL,
      current_zone_id TEXT NOT NULL REFERENCES affected_zones(id),
      current_location_label TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Available', 'Assigned', 'In Transit', 'Maintenance', 'Offline')),
      last_location_update TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      driver_contact TEXT NOT NULL,
      notes TEXT NOT NULL,
      map_x INTEGER NOT NULL,
      map_y INTEGER NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS routes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      origin_zone_id TEXT NOT NULL REFERENCES affected_zones(id),
      destination_zone_id TEXT NOT NULL REFERENCES affected_zones(id),
      origin_label TEXT NOT NULL,
      destination_label TEXT NOT NULL,
      estimated_travel_mins INTEGER NOT NULL,
      distance_km REAL NOT NULL,
      condition TEXT NOT NULL CHECK(condition IN ('Open', 'Caution', 'Blocked')),
      risk_reason TEXT NOT NULL,
      last_assessed_at TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS weather_updates (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id),
      condition TEXT NOT NULL,
      forecast TEXT NOT NULL,
      alert_level TEXT NOT NULL CHECK(alert_level IN ('Normal', 'Advisory', 'Watch', 'Warning')),
      precipitation_mm_hr INTEGER NOT NULL,
      wind_kph INTEGER NOT NULL,
      timestamp TEXT NOT NULL,
      notes TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS relief_requests (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id),
      item_category TEXT NOT NULL CHECK(item_category IN ('Water', 'Food', 'Medical', 'Shelter', 'Hygiene', 'Other')),
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit TEXT NOT NULL,
      urgency TEXT NOT NULL CHECK(urgency IN ('Critical', 'High', 'Normal')),
      destination_name TEXT NOT NULL,
      zone_id TEXT NOT NULL REFERENCES affected_zones(id),
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      notes TEXT NOT NULL,
      required_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('New', 'Planning', 'Proposed', 'Approved', 'In Transit', 'Fulfilled', 'Blocked', 'Cancelled')),
      assigned_delivery_id TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS dispatch_plans (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id),
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      summary TEXT NOT NULL,
      situation_brief TEXT NOT NULL,
      total_requests_evaluated INTEGER NOT NULL,
      feasible_count INTEGER NOT NULL,
      infeasible_count INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Generated', 'Completed')),
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS recommendations (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL REFERENCES dispatch_plans(id),
      request_id TEXT NOT NULL REFERENCES relief_requests(id),
      priority_rank INTEGER NOT NULL,
      feasible INTEGER NOT NULL,
      supplier_id TEXT REFERENCES suppliers(id),
      inventory_item_id TEXT REFERENCES inventory_items(id),
      vehicle_id TEXT REFERENCES vehicles(id),
      route_id TEXT REFERENCES routes(id),
      quantity_allocated INTEGER NOT NULL DEFAULT 0,
      estimated_travel_mins INTEGER,
      estimated_eta TEXT,
      risk_warnings TEXT NOT NULL DEFAULT '[]',
      explanation TEXT NOT NULL,
      checks_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Rejected', 'Blocked')),
      decision_by TEXT,
      decision_at TEXT,
      decision_notes TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents(id),
      request_id TEXT NOT NULL REFERENCES relief_requests(id),
      recommendation_id TEXT REFERENCES recommendations(id),
      supplier_id TEXT NOT NULL REFERENCES suppliers(id),
      inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
      route_id TEXT NOT NULL REFERENCES routes(id),
      quantity INTEGER NOT NULL,
      unit TEXT NOT NULL,
      estimated_departure TEXT NOT NULL,
      estimated_arrival TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Proposed', 'Approved', 'Picked Up', 'In Transit', 'Delivered', 'Delayed', 'Cancelled')),
      approval_status TEXT NOT NULL,
      approved_by TEXT NOT NULL,
      approved_at TEXT NOT NULL,
      status_notes TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS delivery_events (
      id TEXT PRIMARY KEY,
      delivery_id TEXT NOT NULL REFERENCES deliveries(id),
      event_time TEXT NOT NULL,
      actor TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      notes TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS agent_activity (
      id TEXT PRIMARY KEY,
      event_time TEXT NOT NULL,
      agent_or_user TEXT NOT NULL,
      agent_role TEXT NOT NULL,
      action TEXT NOT NULL,
      related_request_id TEXT,
      related_delivery_id TEXT,
      explanation TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK(outcome IN ('Success', 'Warning', 'Blocked', 'Info')),
      is_simulated INTEGER NOT NULL DEFAULT 1
    );
  `);
}

export function resetDemoData(db: DatabaseSync): void {
  db.exec('PRAGMA foreign_keys = OFF;');
  const tables = [
    'agent_activity',
    'delivery_events',
    'deliveries',
    'recommendations',
    'dispatch_plans',
    'relief_requests',
    'weather_updates',
    'routes',
    'vehicles',
    'inventory_items',
    'suppliers',
    'affected_zones',
    'incidents',
    'users',
  ];
  for (const t of tables) {
    db.exec(`DELETE FROM ${t};`);
  }
  db.exec('PRAGMA foreign_keys = ON;');
  seedDemoData(db);
}

export function seedDemoData(db: DatabaseSync): void {
  const insertUser = db.prepare(
    `INSERT INTO users (id, name, role, title, email, is_active) VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertUser.run('USR-COORD', 'Elena Vance', 'Coordinator', 'Lead Operations Coordinator', 'elena.vance@relieflink.demo', 1);
  insertUser.run('USR-VIEW', 'Marcus Reed', 'Viewer', 'Regional Liaison Observer', 'marcus.reed@relieflink.demo', 1);

  db.prepare(
    `INSERT INTO incidents (id, name, type, severity, region, description, simulated_time, last_updated, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    'INC-001',
    'Riverbend Flood Response',
    'Flood',
    'High',
    'Riverbend Basin',
    'Simulated seasonal river surge affecting four basin communities. Heavy rainfall is easing, one primary river bridge is blocked, one creek culvert is washed out, and two bypass corridors remain under caution advisories.',
    '2026-12-09T14:30:00',
    '2026-12-09T14:25:00'
  );

  const insertZone = db.prepare(
    `INSERT INTO affected_zones (id, incident_id, name, population_affected, access_status, risk_level, map_x, map_y, notes, is_simulated)
     VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertZone.run('Z-NB', 'North Bank', 4200, 'Restricted (Bypass Only)', 'High', 210, 105, 'Primary North Bridge closed; access limited to Ridgeway Bypass or Riverbank Loop under caution.');
  insertZone.run('Z-CM', 'Central Market', 6800, 'Open', 'Moderate', 235, 330, 'Primary valley logistics hub; low-lying riverbank blocks sandbagged.');
  insertZone.run('Z-EV', 'East Village', 3150, 'Caution', 'High', 600, 320, 'East Valley Causeway open; northern loop lane narrowed by mudslide clearing.');
  insertZone.run('Z-HS', 'Hilltop Shelter', 1900, 'Open', 'Low', 590, 95, 'High-ground staging shelter and medical reserve depot.');

  const insertSupplier = db.prepare(
    `INSERT INTO suppliers (id, name, zone_id, region, contact_name, contact_details, operating_status, last_confirmed_at, notes, map_x, map_y, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertSupplier.run('SUP-01', 'Valley Bottling & Relief Hub', 'Z-CM', 'Central Market South', 'Priya Nair', '+1 (555) 201-4410', 'Operational', '2026-12-09T14:05:00', 'Primary bulk water and hygiene staging warehouse.', 175, 355);
  insertSupplier.run('SUP-02', 'Crestline Medical Supply', 'Z-HS', 'Hilltop Ridge', 'Dr. Owen Mercer', '+1 (555) 201-8892', 'Operational', '2026-12-09T14:15:00', 'Temperature-controlled medical and pediatric depot.', 645, 75);
  insertSupplier.run('SUP-03', 'Harbor Grain & Dry Goods', 'Z-CM', 'Central Market East', 'Hannah Cho', '+1 (555) 201-3304', 'Operational', '2026-12-09T13:50:00', 'Pre-packed dry rations and ready-to-eat family meal boxes.', 295, 360);
  insertSupplier.run('SUP-04', 'Northside Community Depot', 'Z-NB', 'North Bank', 'Tomas Alvarez', '+1 (555) 201-7120', 'Limited', '2026-12-09T12:40:00', 'Low stock due to bridge closure; generator running at 60% capacity.', 150, 85);
  insertSupplier.run('SUP-05', 'Eastside Shelter Cooperative', 'Z-EV', 'East Village', 'Nadia Brooks', '+1 (555) 201-6590', 'Operational', '2026-12-09T14:10:00', 'Bedding, cots, thermal blankets, and warming gear.', 660, 345);

  const insertInv = db.prepare(
    `INSERT INTO inventory_items (id, supplier_id, item_name, category, available_quantity, reserved_quantity, unit, expiry_date, low_stock_threshold, last_updated, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertInv.run('INV-01', 'SUP-01', 'Drinking Water', 'Water', 1200, 180, 'cases', '2027-06-30', 200, '2026-12-09T14:05:00');
  insertInv.run('INV-02', 'SUP-04', 'Drinking Water', 'Water', 140, 0, 'cases', '2027-05-15', 200, '2026-12-09T12:40:00');
  insertInv.run('INV-03', 'SUP-03', 'Ready-to-Eat Food Kits', 'Food', 450, 0, 'kits', '2027-03-15', 100, '2026-12-09T13:50:00');
  insertInv.run('INV-04', 'SUP-01', 'Ready-to-Eat Food Kits', 'Food', 160, 0, 'kits', '2027-02-20', 100, '2026-12-09T14:05:00');
  insertInv.run('INV-05', 'SUP-02', 'First-Aid Kits', 'Medical', 240, 60, 'kits', '2028-01-10', 60, '2026-12-09T14:15:00');
  insertInv.run('INV-06', 'SUP-05', 'Thermal Blankets', 'Shelter', 520, 120, 'units', null, 120, '2026-12-09T14:10:00');
  insertInv.run('INV-07', 'SUP-04', 'Thermal Blankets', 'Shelter', 55, 0, 'units', null, 80, '2026-12-09T12:40:00');
  insertInv.run('INV-08', 'SUP-01', 'Hygiene Kits', 'Hygiene', 340, 0, 'kits', '2027-09-01', 80, '2026-12-09T14:05:00');
  insertInv.run('INV-09', 'SUP-04', 'Hygiene Kits', 'Hygiene', 35, 0, 'kits', '2027-08-10', 60, '2026-12-09T12:40:00');
  insertInv.run('INV-10', 'SUP-02', 'Infant Supplies', 'Other', 40, 0, 'packs', '2027-04-01', 50, '2026-12-09T14:15:00');
  insertInv.run('INV-11', 'SUP-04', 'Infant Supplies', 'Other', 60, 0, 'packs', '2026-11-15', 50, '2026-12-09T12:40:00');

  const insertVehicle = db.prepare(
    `INSERT INTO vehicles (id, code, type, capacity, capacity_unit, current_zone_id, current_location_label, status, last_location_update, driver_name, driver_contact, notes, map_x, map_y, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertVehicle.run('VEH-01', 'RL-TRK-01', 'Heavy Box Truck', 450, 'units', 'Z-CM', 'Central Market Staging Yard', 'Available', '2026-12-09T14:20:00', 'Devon Cole', '+1 (555) 310-1101', 'High-clearance axle suitable for shallow standing water.', 205, 315);
  insertVehicle.run('VEH-02', 'RL-VAN-02', '4x4 Utility Van', 160, 'units', 'Z-HS', 'Hilltop Shelter Bay 2', 'Available', '2026-12-09T14:18:00', 'Maya Lin', '+1 (555) 310-1102', 'Equipped with medical racks and portable winch.', 555, 115);
  insertVehicle.run('VEH-03', 'RL-TRK-03', 'Medium Cargo Truck', 300, 'units', 'Z-CM', 'Harbor Grain Loading Dock', 'Available', '2026-12-09T14:22:00', 'Carlos Vega', '+1 (555) 310-1103', 'Liftgate operational; fueled 95%.', 270, 325);
  insertVehicle.run('VEH-04', 'RL-SPR-04', 'Relief Sprinter Van', 200, 'units', 'Z-CM', 'En route · Market Aid Point', 'In Transit', '2026-12-09T14:24:00', 'Amina Patel', '+1 (555) 310-1104', 'Carrying DEL-2001 water pallets.', 255, 290);
  insertVehicle.run('VEH-05', 'RL-MED-05', 'Rapid Medical Van', 100, 'units', 'Z-EV', 'Upper Crest · Descending to East Village', 'In Transit', '2026-12-09T14:23:00', 'Lucas Grant', '+1 (555) 310-1105', 'Carrying DEL-2002 trauma & first-aid kits.', 605, 210);
  insertVehicle.run('VEH-06', 'RL-AT-06', 'All-Terrain Relief Truck', 250, 'units', 'Z-EV', 'Riverbank Loop · Delayed at Mile 6', 'In Transit', '2026-12-09T14:21:00', 'Samira Haddad', '+1 (555) 310-1106', 'Delayed at mudslide clearing checkpoint (DEL-2003).', 460, 175);
  insertVehicle.run('VEH-07', 'RL-CLD-07', 'Cold-Chain Van', 150, 'units', 'Z-CM', 'Central Service Depot', 'Maintenance', '2026-12-09T11:30:00', 'Unassigned', 'N/A', 'Alternator repair underway; unavailable until 19:00.', 160, 315);
  insertVehicle.run('VEH-08', 'RL-VAN-08', 'Regional Cargo Van', 180, 'units', 'Z-CM', 'Central Market Annex', 'Available', '2026-12-09T14:19:00', 'Jordan Blake', '+1 (555) 310-1108', 'Cleared for light-to-medium basin runs.', 245, 355);

  const insertRoute = db.prepare(
    `INSERT INTO routes (id, name, origin_zone_id, destination_zone_id, origin_label, destination_label, estimated_travel_mins, distance_km, condition, risk_reason, last_assessed_at, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertRoute.run('RTE-01', 'North Bridge Direct', 'Z-CM', 'Z-NB', 'Central Market', 'North Bank', 22, 6.4, 'Blocked', 'Bridge pier scour and submerged north approach; closed by civil engineers.', '2026-12-09T13:45:00');
  insertRoute.run('RTE-02', 'Ridgeway Bypass', 'Z-CM', 'Z-NB', 'Central Market', 'North Bank', 42, 14.8, 'Caution', 'Standing water on west levee shoulder; single-lane escorted convoy (+15 min buffer).', '2026-12-09T14:10:00');
  insertRoute.run('RTE-03', 'Hilltop Spine Road', 'Z-HS', 'Z-CM', 'Hilltop Shelter', 'Central Market', 24, 11.2, 'Open', 'Elevated dry grade; all lanes clear.', '2026-12-09T14:00:00');
  insertRoute.run('RTE-04', 'East Valley Causeway', 'Z-CM', 'Z-EV', 'Central Market', 'East Village', 19, 9.5, 'Open', 'Debris cleared at 12:30; normal transit speed.', '2026-12-09T14:05:00');
  insertRoute.run('RTE-05', 'Riverbank Access Loop', 'Z-EV', 'Z-NB', 'East Village', 'North Bank', 36, 13.4, 'Caution', 'Mudslide cleanup on east lane; alternating single-lane traffic.', '2026-12-09T14:18:00');
  insertRoute.run('RTE-06', 'Upper Crest Connector', 'Z-HS', 'Z-EV', 'Hilltop Shelter', 'East Village', 20, 8.8, 'Open', 'Ridge corridor unaffected by runoff.', '2026-12-09T14:12:00');
  insertRoute.run('RTE-07', 'Lowland Creek Shortcut', 'Z-NB', 'Z-HS', 'North Bank', 'Hilltop Shelter', 18, 7.1, 'Blocked', 'Culvert washout at Mile 4; impassable for cargo vehicles.', '2026-12-09T13:30:00');

  db.prepare(
    `INSERT INTO weather_updates (id, incident_id, condition, forecast, alert_level, precipitation_mm_hr, wind_kph, timestamp, notes, is_simulated)
     VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    'WTH-01',
    'Heavy rain easing to moderate showers',
    'Precipitation tapering over next 6 hours; Riverbend gauge crest expected at 17:00 before gradual recession.',
    'Warning',
    14,
    38,
    '2026-12-09T14:20:00',
    'Simulated regional weather feed: watch for localized standing water in low-lying corridors.'
  );

  const insertReq = db.prepare(
    `INSERT INTO relief_requests (id, incident_id, item_category, item_name, quantity, unit, urgency, destination_name, zone_id, contact_name, contact_phone, notes, required_by, created_at, status, assigned_delivery_id, is_simulated)
     VALUES (?, 'INC-001', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertReq.run('REQ-1001', 'Water', 'Drinking Water', 300, 'cases', 'Critical', 'North Bank Community Shelter', 'Z-NB', 'Rachel Ortiz', '+1 (555) 401-2201', 'Potable water reserves below 4 hours for 380 residents.', '2026-12-09T16:30:00', '2026-12-09T11:20:00', 'New', null);
  insertReq.run('REQ-1002', 'Other', 'Infant Supplies', 180, 'packs', 'Critical', 'North Bank Pediatric Field Clinic', 'Z-NB', 'Dr. Samir Bose', '+1 (555) 401-2209', 'Urgent formula, sterile water, and infant care packs for displaced families.', '2026-12-09T16:00:00', '2026-12-09T11:45:00', 'New', null);
  insertReq.run('REQ-1003', 'Food', 'Ready-to-Eat Food Kits', 200, 'kits', 'High', 'East Village School Hub', 'Z-EV', 'Gavin Park', '+1 (555) 401-3312', 'Dinner rations for evening shelter intake.', '2026-12-09T18:00:00', '2026-12-09T12:00:00', 'New', null);
  insertReq.run('REQ-1004', 'Medical', 'First-Aid Kits', 90, 'kits', 'High', 'Central Market Triage Post', 'Z-CM', 'Nurse Clara Bell', '+1 (555) 401-4405', 'Replenish wound care and trauma dressing kits.', '2026-12-09T17:30:00', '2026-12-09T12:30:00', 'New', null);
  insertReq.run('REQ-1005', 'Hygiene', 'Hygiene Kits', 120, 'kits', 'Normal', 'Hilltop Shelter Annex', 'Z-HS', 'Owen Tate', '+1 (555) 401-5518', 'Sanitation kits for incoming evacuee families.', '2026-12-09T20:00:00', '2026-12-09T13:05:00', 'New', null);
  insertReq.run('REQ-1006', 'Shelter', 'Thermal Blankets', 150, 'units', 'Normal', 'East Village Senior Hall', 'Z-EV', 'Miriam Flores', '+1 (555) 401-6620', 'Overnight warming blankets for elderly shelter wing.', '2026-12-09T21:00:00', '2026-12-09T13:20:00', 'New', null);
  insertReq.run('REQ-1007', 'Water', 'Drinking Water', 180, 'cases', 'High', 'Central Market Aid Point', 'Z-CM', 'Tariq Nasser', '+1 (555) 401-7710', 'Active replenishment already dispatched.', '2026-12-09T15:00:00', '2026-12-09T10:15:00', 'In Transit', 'DEL-2001');
  insertReq.run('REQ-1008', 'Medical', 'First-Aid Kits', 60, 'kits', 'Critical', 'East Village Clinic', 'Z-EV', 'Dr. Leah Kim', '+1 (555) 401-8811', 'Emergency clinic trauma restock.', '2026-12-09T15:15:00', '2026-12-09T10:30:00', 'In Transit', 'DEL-2002');
  insertReq.run('REQ-1009', 'Shelter', 'Thermal Blankets', 120, 'units', 'High', 'North Bank Overflow Gym', 'Z-NB', 'Victor Santos', '+1 (555) 401-9914', 'Blanket drop delayed by mudslide clearing on Riverbank Loop.', '2026-12-09T15:30:00', '2026-12-09T10:45:00', 'In Transit', 'DEL-2003');

  const insertDel = db.prepare(
    `INSERT INTO deliveries (id, incident_id, request_id, recommendation_id, supplier_id, inventory_item_id, vehicle_id, route_id, quantity, unit, estimated_departure, estimated_arrival, status, approval_status, approved_by, approved_at, status_notes, created_at, updated_at, is_simulated)
     VALUES (?, 'INC-001', ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Elena Vance', ?, ?, ?, ?, 1)`
  );
  insertDel.run('DEL-2001', 'REQ-1007', 'SUP-01', 'INV-01', 'VEH-04', 'RTE-04', 180, 'cases', '2026-12-09T13:55:00', '2026-12-09T14:40:00', 'In Transit', '2026-12-09T13:30:00', 'Departed Central Market hub on schedule.', '2026-12-09T13:30:00', '2026-12-09T14:24:00');
  insertDel.run('DEL-2002', 'REQ-1008', 'SUP-02', 'INV-05', 'VEH-05', 'RTE-06', 60, 'kits', '2026-12-09T14:05:00', '2026-12-09T14:45:00', 'In Transit', '2026-12-09T13:45:00', 'Descending Upper Crest Connector toward East Village.', '2026-12-09T13:45:00', '2026-12-09T14:23:00');
  insertDel.run('DEL-2003', 'REQ-1009', 'SUP-05', 'INV-06', 'VEH-06', 'RTE-05', 120, 'units', '2026-12-09T13:40:00', '2026-12-09T15:10:00', 'Delayed', '2026-12-09T13:15:00', 'Held 25 mins at Riverbank Access Loop mudslide clearing checkpoint.', '2026-12-09T13:15:00', '2026-12-09T14:21:00');

  const insertEvent = db.prepare(
    `INSERT INTO delivery_events (id, delivery_id, event_time, actor, previous_status, new_status, notes, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertEvent.run('EVT-01', 'DEL-2001', '2026-12-09T13:30:00', 'Elena Vance (Coordinator)', 'Proposed', 'Approved', 'Approved 180 cases water from Valley Bottling via RL-SPR-04.');
  insertEvent.run('EVT-02', 'DEL-2001', '2026-12-09T13:55:00', 'Amina Patel (Driver)', 'Approved', 'Picked Up', 'Loaded 180 water cases at Valley Bottling.');
  insertEvent.run('EVT-03', 'DEL-2001', '2026-12-09T14:05:00', 'Amina Patel (Driver)', 'Picked Up', 'In Transit', 'En route to Central Market Aid Point.');
  insertEvent.run('EVT-04', 'DEL-2002', '2026-12-09T13:45:00', 'Elena Vance (Coordinator)', 'Proposed', 'Approved', 'Approved 60 first-aid kits from Crestline Medical via RL-MED-05.');
  insertEvent.run('EVT-05', 'DEL-2002', '2026-12-09T14:10:00', 'Lucas Grant (Driver)', 'Approved', 'In Transit', 'Picked up medical kits and departed Hilltop Shelter via Upper Crest Connector.');
  insertEvent.run('EVT-06', 'DEL-2003', '2026-12-09T13:15:00', 'Elena Vance (Coordinator)', 'Proposed', 'Approved', 'Approved 120 blankets from Eastside Cooperative via RL-AT-06.');
  insertEvent.run('EVT-07', 'DEL-2003', '2026-12-09T13:40:00', 'Samira Haddad (Driver)', 'Approved', 'In Transit', 'Departed East Village on Riverbank Access Loop (Caution).');
  insertEvent.run('EVT-08', 'DEL-2003', '2026-12-09T14:21:00', 'Elena Vance (Coordinator)', 'In Transit', 'Delayed', 'Flagged 25-minute delay due to single-lane mudslide cleanup on RTE-05.');

  const insertAct = db.prepare(
    `INSERT INTO agent_activity (id, event_time, agent_or_user, agent_role, action, related_request_id, related_delivery_id, explanation, outcome, is_simulated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertAct.run('ACT-01', '2026-12-09T11:20:00', 'Rachel Ortiz', 'Requester', 'Request Created', 'REQ-1001', null, 'Created Critical request for 300 cases Drinking Water at North Bank Community Shelter.', 'Info');
  insertAct.run('ACT-02', '2026-12-09T11:45:00', 'Dr. Samir Bose', 'Requester', 'Request Created', 'REQ-1002', null, 'Created Critical request for 180 packs Infant Supplies at North Bank Pediatric Field Clinic.', 'Info');
  insertAct.run('ACT-03', '2026-12-09T13:15:00', 'Elena Vance', 'Coordinator', 'Delivery Approved', 'REQ-1009', 'DEL-2003', 'Reserved 120 Thermal Blankets at Eastside Shelter Cooperative and assigned RL-AT-06.', 'Success');
  insertAct.run('ACT-04', '2026-12-09T13:30:00', 'Elena Vance', 'Coordinator', 'Delivery Approved', 'REQ-1007', 'DEL-2001', 'Reserved 180 cases Drinking Water at Valley Bottling and assigned RL-SPR-04.', 'Success');
  insertAct.run('ACT-05', '2026-12-09T13:45:00', 'Elena Vance', 'Coordinator', 'Delivery Approved', 'REQ-1008', 'DEL-2002', 'Reserved 60 First-Aid Kits at Crestline Medical Supply and assigned RL-MED-05.', 'Success');
  insertAct.run('ACT-06', '2026-12-09T13:45:00', 'Route Agent', 'Route Agent', 'Route Condition Update', null, null, 'Marked RTE-01 (North Bridge Direct) as Blocked due to pier scour and submerged approach.', 'Blocked');
  insertAct.run('ACT-07', '2026-12-09T14:20:00', 'Situation Agent', 'Situation Agent', 'Weather Advisory Logged', null, null, 'Heavy rain easing to moderate showers (14 mm/hr); river crest projected at 17:00.', 'Warning');
  insertAct.run('ACT-08', '2026-12-09T14:21:00', 'Elena Vance', 'Coordinator', 'Delivery Delayed', 'REQ-1009', 'DEL-2003', 'Updated DEL-2003 status to Delayed; ETA pushed to 15:10 due to RTE-05 mudslide clearing.', 'Warning');
}
