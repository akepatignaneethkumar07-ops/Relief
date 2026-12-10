import type { DispatchPlan, OpsSnapshot, UserRole } from '../../shared/types.ts';

export interface ActorContext {
  role: UserRole;
  name: string;
}

async function requestJson<T>(url: string, options: RequestInit = {}, actor?: ActorContext): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (actor) {
    headers.set('x-user-role', actor.role);
    headers.set('x-user-name', actor.name);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSnapshot: () => requestJson<OpsSnapshot>('/api/snapshot'),

  createRequest: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ id: string; snapshot: OpsSnapshot }>(
      '/api/requests',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  updateRequest: (id: string, payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/requests/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  createSupplier: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ id: string; snapshot: OpsSnapshot }>(
      '/api/suppliers',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  updateSupplier: (id: string, payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/suppliers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  createInventory: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ id: string; snapshot: OpsSnapshot }>(
      '/api/inventory',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  updateInventory: (id: string, payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/inventory/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  createVehicle: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ id: string; snapshot: OpsSnapshot }>(
      '/api/vehicles',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  updateVehicle: (id: string, payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/vehicles/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  updateRoute: (id: string, payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/routes/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  generateDispatchPlan: (actor: ActorContext) =>
    requestJson<{ plan: DispatchPlan; snapshot: OpsSnapshot }>(
      '/api/dispatch/generate',
      { method: 'POST', body: JSON.stringify({}) },
      actor
    ),

  approveRecommendation: (id: string, notes: string, actor: ActorContext) =>
    requestJson<{ deliveryId: string; snapshot: OpsSnapshot }>(
      `/api/recommendations/${encodeURIComponent(id)}/approve`,
      { method: 'POST', body: JSON.stringify({ notes }) },
      actor
    ),

  rejectRecommendation: (id: string, notes: string, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/recommendations/${encodeURIComponent(id)}/reject`,
      { method: 'POST', body: JSON.stringify({ notes }) },
      actor
    ),

  updateDeliveryStatus: (id: string, status: string, notes: string, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      `/api/deliveries/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status, notes }) },
      actor
    ),

  updateIncident: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      '/api/incident',
      { method: 'PATCH', body: JSON.stringify(payload) },
      actor
    ),

  addWeatherUpdate: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ id: string; snapshot: OpsSnapshot }>(
      '/api/weather',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  simulateDelay: (payload: Record<string, unknown>, actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      '/api/demo/simulate-delay',
      { method: 'POST', body: JSON.stringify(payload) },
      actor
    ),

  resetDemo: (actor: ActorContext) =>
    requestJson<{ snapshot: OpsSnapshot }>(
      '/api/demo/reset',
      { method: 'POST', body: JSON.stringify({}) },
      actor
    ),
};
