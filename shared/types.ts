export type UserRole = 'Coordinator' | 'Viewer';

export type ItemCategory = 'Water' | 'Food' | 'Medical' | 'Shelter' | 'Hygiene' | 'Other';
export type UrgencyLevel = 'Critical' | 'High' | 'Normal';
export type RequestStatus =
  | 'New'
  | 'Planning'
  | 'Proposed'
  | 'Approved'
  | 'In Transit'
  | 'Fulfilled'
  | 'Blocked'
  | 'Cancelled';

export type SupplierStatus = 'Operational' | 'Limited' | 'Closed';
export type VehicleStatus = 'Available' | 'Assigned' | 'In Transit' | 'Maintenance' | 'Offline';
export type RouteCondition = 'Open' | 'Caution' | 'Blocked';
export type WeatherAlertLevel = 'Normal' | 'Advisory' | 'Watch' | 'Warning';

export type DeliveryStatus =
  | 'Proposed'
  | 'Approved'
  | 'Picked Up'
  | 'In Transit'
  | 'Delivered'
  | 'Delayed'
  | 'Cancelled';

export type RecommendationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Blocked';
export type ActivityOutcome = 'Success' | 'Warning' | 'Blocked' | 'Info';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  title: string;
  email: string;
  is_active: number;
}

export interface Incident {
  id: string;
  name: string;
  type: string;
  severity: string;
  region: string;
  description: string;
  simulated_time: string;
  last_updated: string;
  is_simulated: number;
}

export interface AffectedZone {
  id: string;
  incident_id: string;
  name: string;
  population_affected: number;
  access_status: string;
  risk_level: string;
  map_x: number;
  map_y: number;
  notes: string;
  is_simulated: number;
}

export interface ReliefRequest {
  id: string;
  incident_id: string;
  item_category: ItemCategory;
  item_name: string;
  quantity: number;
  unit: string;
  urgency: UrgencyLevel;
  destination_name: string;
  zone_id: string;
  zone_name?: string;
  contact_name: string;
  contact_phone: string;
  notes: string;
  required_by: string;
  created_at: string;
  status: RequestStatus;
  assigned_delivery_id: string | null;
  is_simulated: number;
}

export interface Supplier {
  id: string;
  name: string;
  zone_id: string;
  zone_name?: string;
  region: string;
  contact_name: string;
  contact_details: string;
  operating_status: SupplierStatus;
  last_confirmed_at: string;
  notes: string;
  map_x: number;
  map_y: number;
  is_simulated: number;
}

export interface InventoryItem {
  id: string;
  supplier_id: string;
  supplier_name?: string;
  supplier_status?: SupplierStatus;
  supplier_zone_id?: string;
  item_name: string;
  category: ItemCategory;
  available_quantity: number;
  reserved_quantity: number;
  unreserved_quantity?: number;
  unit: string;
  expiry_date: string | null;
  low_stock_threshold: number;
  last_updated: string;
  stock_state?: 'Available' | 'Low' | 'Reserved' | 'Expired' | 'Unavailable';
  is_simulated: number;
}

export interface Vehicle {
  id: string;
  code: string;
  type: string;
  capacity: number;
  capacity_unit: string;
  current_zone_id: string;
  current_zone_name?: string;
  current_location_label: string;
  status: VehicleStatus;
  last_location_update: string;
  driver_name: string;
  driver_contact: string;
  notes: string;
  map_x: number;
  map_y: number;
  is_simulated: number;
}

export interface RouteRecord {
  id: string;
  name: string;
  origin_zone_id: string;
  destination_zone_id: string;
  origin_label: string;
  destination_label: string;
  estimated_travel_mins: number;
  distance_km: number;
  condition: RouteCondition;
  risk_reason: string;
  last_assessed_at: string;
  is_simulated: number;
}

export interface WeatherUpdate {
  id: string;
  incident_id: string;
  condition: string;
  forecast: string;
  alert_level: WeatherAlertLevel;
  precipitation_mm_hr: number;
  wind_kph: number;
  timestamp: string;
  notes: string;
  is_simulated: number;
}

export interface AgentCheckStep {
  agent: 'Situation Agent' | 'Supply Agent' | 'Fleet Agent' | 'Route Agent' | 'Dispatch Agent' | 'Audit Agent';
  status: 'Passed' | 'Warning' | 'Failed';
  summary: string;
  details: string[];
}

export interface Recommendation {
  id: string;
  plan_id: string;
  request_id: string;
  priority_rank: number;
  feasible: boolean;
  supplier_id: string | null;
  inventory_item_id: string | null;
  vehicle_id: string | null;
  route_id: string | null;
  quantity_allocated: number;
  estimated_travel_mins: number | null;
  estimated_eta: string | null;
  risk_warnings: string[];
  explanation: string;
  checks: AgentCheckStep[];
  status: RecommendationStatus;
  decision_by: string | null;
  decision_at: string | null;
  decision_notes: string | null;
  is_simulated: number;
  // Joined fields
  request?: ReliefRequest;
  supplier?: Supplier | null;
  inventory_item?: InventoryItem | null;
  vehicle?: Vehicle | null;
  route?: RouteRecord | null;
}

export interface DispatchPlan {
  id: string;
  incident_id: string;
  created_at: string;
  created_by: string;
  summary: string;
  situation_brief: string;
  total_requests_evaluated: number;
  feasible_count: number;
  infeasible_count: number;
  status: 'Generated' | 'Completed';
  is_simulated: number;
  recommendations: Recommendation[];
}

export interface DeliveryEvent {
  id: string;
  delivery_id: string;
  event_time: string;
  actor: string;
  previous_status: string | null;
  new_status: string;
  notes: string;
  is_simulated: number;
}

export interface Delivery {
  id: string;
  incident_id: string;
  request_id: string;
  recommendation_id: string | null;
  supplier_id: string;
  inventory_item_id: string;
  vehicle_id: string;
  route_id: string;
  quantity: number;
  unit: string;
  estimated_departure: string;
  estimated_arrival: string;
  status: DeliveryStatus;
  approval_status: 'Approved' | 'Cancelled';
  approved_by: string;
  approved_at: string;
  status_notes: string;
  created_at: string;
  updated_at: string;
  is_simulated: number;
  // Joined display fields
  request_item_name?: string;
  request_urgency?: UrgencyLevel;
  destination_name?: string;
  destination_zone_name?: string;
  supplier_name?: string;
  vehicle_code?: string;
  vehicle_type?: string;
  driver_name?: string;
  driver_contact?: string;
  route_name?: string;
  route_condition?: RouteCondition;
  events?: DeliveryEvent[];
}

export interface AgentActivity {
  id: string;
  event_time: string;
  agent_or_user: string;
  agent_role: string;
  action: string;
  related_request_id: string | null;
  related_delivery_id: string | null;
  explanation: string;
  outcome: ActivityOutcome;
  is_simulated: number;
}

export interface DashboardMetrics {
  open_requests: number;
  critical_requests: number;
  available_vehicles: number;
  active_deliveries: number;
  delayed_deliveries: number;
  low_stock_items: number;
}

export interface OpsSnapshot {
  users: User[];
  incident: Incident;
  zones: AffectedZone[];
  requests: ReliefRequest[];
  suppliers: Supplier[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  routes: RouteRecord[];
  weather: WeatherUpdate[];
  latest_plan: DispatchPlan | null;
  recommendations: Recommendation[];
  deliveries: Delivery[];
  activities: AgentActivity[];
  metrics: DashboardMetrics;
}
