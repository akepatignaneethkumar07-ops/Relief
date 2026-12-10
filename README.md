# ReliefLink Swarm

**ReliefLink Swarm** is a hackathon prototype for emergency operations and explainable supply-chain dispatch coordination during a simulated disaster (**Riverbend Flood Response**).

> **Simulated Prototype Notice:** All incident records, weather alerts, road conditions, supplier inventories, vehicle locations, and dispatch recommendations are fictional demonstration data. This application does **not** provide live emergency intelligence, verified safe routing, or autonomous real-world dispatch. Human coordinator approval is required before any delivery is created.

## Key Capabilities

- **Role-Based Access Control (UI + Backend Enforcement):**
  - **Coordinator**: Create/edit relief requests, manage suppliers/inventory/vehicles/routes, generate dispatch plans, approve/reject recommendations, update delivery statuses, and control simulated demo conditions.
  - **Viewer**: Read-only access across dashboard, requests, inventory, fleet, control tower, and activity logs. All mutating API routes enforce `x-user-role` and return `403 Forbidden` for Viewer requests.
- **Explainable Demo Agent Workflow:**
  1. **Situation Agent**: Evaluates incident severity, weather alerts, affected zones, and stale data (>2h).
  2. **Supply Agent**: Verifies unreserved stock, supplier operational status, and expiry dates against simulated time.
  3. **Fleet Agent**: Validates available vehicles and carrying capacity without double-booking.
  4. **Route Agent**: Inspects road corridors, excludes `Blocked` routes, and flags `Caution` warnings.
  5. **Dispatch Agent**: Ranks requests (`Critical` → `High` → `Normal`, then earliest `required_by` and oldest `created_at`) and recommends the fastest low-risk plan or explains exact blocking constraints (`No feasible plan`).
  6. **Audit Agent**: Logs every check, recommendation, approval, rejection, and delivery transition.
- **Persistent SQLite Database (`node:sqlite`):**
  14 connected tables: `users`, `incidents`, `affected_zones`, `relief_requests`, `suppliers`, `inventory_items`, `vehicles`, `routes`, `weather_updates`, `dispatch_plans`, `recommendations`, `deliveries`, `delivery_events`, and `agent_activity`.

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

## Demo Walkthrough

1. Review the **Operations Dashboard** and interactive **Riverbend Basin Schematic Map** (`North Bridge Direct` is Blocked; `Ridgeway Bypass` and `Riverbank Access Loop` are Caution).
2. Click **Generate Dispatch Plan** to run the 6-agent pipeline:
   - `REQ-1001` (Critical Drinking Water) is recommended via `Valley Bottling` + `RL-TRK-01` on `Ridgeway Bypass` with a Caution warning.
   - `REQ-1002` (Critical Infant Supplies, 180 packs) reports **No feasible plan**, explaining that only 40 unexpired packs exist at `SUP-02` and 60 packs at `SUP-04` are expired (`2026-11-15`).
3. Approve a feasible recommendation to reserve stock, assign the vehicle, create a delivery, and update metrics.
4. Track or cancel deliveries in the **Delivery Control Tower** (cancelling releases reservations and frees the vehicle).
5. Use **Settings / Demo Data** to inject weather alerts, block routes for replanning, simulate delays, export JSON, or reset the demo database.
