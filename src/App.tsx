import { useCallback, useEffect, useState } from 'react';
import type { DeliveryStatus, OpsSnapshot, Recommendation, ReliefRequest, UserRole } from '../shared/types.ts';
import { Layout, type NavPageId } from './components/Layout.tsx';
import { RequestModal } from './components/RequestModal.tsx';
import { api, type ActorContext } from './lib/api.ts';
import { ActivityPage } from './pages/ActivityPage.tsx';
import { ControlTowerPage } from './pages/ControlTowerPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { FleetPage } from './pages/FleetPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { RequestsPage } from './pages/RequestsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

export default function App() {
  const [snapshot, setSnapshot] = useState<OpsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [activeRole, setActiveRole] = useState<UserRole>('Coordinator');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<ReliefRequest | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [busyRecId, setBusyRecId] = useState<string | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.getSnapshot();
      setSnapshot(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load operations data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot]);

  const actor: ActorContext = {
    role: activeRole,
    name: activeRole === 'Coordinator' ? 'Elena Vance' : 'Marcus Reed',
  };

  const handleRoleChange = (role: UserRole) => {
    setActiveRole(role);
    showToast('success', `Switched to ${role} role (${role === 'Coordinator' ? 'full dispatch access' : 'read-only view'}).`);
  };

  const handleSaveRequest = async (payload: Record<string, unknown>, editId?: string) => {
    if (editId) {
      const res = await api.updateRequest(editId, payload, actor);
      setSnapshot(res.snapshot);
      showToast('success', `Updated relief request ${editId}.`);
    } else {
      const res = await api.createRequest(payload, actor);
      setSnapshot(res.snapshot);
      showToast('success', `Created relief request ${res.id}.`);
    }
  };

  const handleGeneratePlan = async () => {
    setGeneratingPlan(true);
    try {
      const res = await api.generateDispatchPlan(actor);
      setSnapshot(res.snapshot);
      showToast(
        'success',
        `Dispatch plan ${res.plan.id} generated: ${res.plan.feasible_count} feasible, ${res.plan.infeasible_count} blocked.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to generate dispatch plan.');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleApproveRec = async (rec: Recommendation) => {
    setBusyRecId(rec.id);
    try {
      const res = await api.approveRecommendation(rec.id, 'Approved by coordinator.', actor);
      setSnapshot(res.snapshot);
      showToast('success', `Approved ${rec.request_id}. Created delivery ${res.deliveryId} and reserved inventory.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyRecId(null);
    }
  };

  const handleRejectRec = async (rec: Recommendation) => {
    setBusyRecId(rec.id);
    try {
      const res = await api.rejectRecommendation(rec.id, 'Rejected by coordinator.', actor);
      setSnapshot(res.snapshot);
      showToast('success', `Rejected recommendation for ${rec.request_id}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusyRecId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 space-y-3">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          <div className="text-xs text-slate-500">Loading simulated ReliefLink Swarm database...</div>
        </div>
      </div>
    );
  }

  if (loadError || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-lg border border-red-200 bg-white p-6 space-y-3">
          <h1 className="text-base font-semibold text-red-700">Failed to Load Operations Workspace</h1>
          <p className="text-sm text-slate-600">{loadError ?? 'Database snapshot unavailable.'}</p>
          <button
            type="button"
            onClick={fetchSnapshot}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      incident={snapshot.incident}
      users={snapshot.users}
      activeRole={activeRole}
      onRoleChange={handleRoleChange}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {activePage === 'dashboard' && (
        <DashboardPage
          snapshot={snapshot}
          role={activeRole}
          generatingPlan={generatingPlan}
          busyRecId={busyRecId}
          onGeneratePlan={handleGeneratePlan}
          onOpenCreateRequest={() => {
            setEditingRequest(null);
            setRequestModalOpen(true);
          }}
          onApproveRec={handleApproveRec}
          onRejectRec={handleRejectRec}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'requests' && (
        <RequestsPage
          snapshot={snapshot}
          role={activeRole}
          onCreateRequest={() => {
            setEditingRequest(null);
            setRequestModalOpen(true);
          }}
          onEditRequest={(req) => {
            setEditingRequest(req);
            setRequestModalOpen(true);
          }}
        />
      )}

      {activePage === 'inventory' && (
        <InventoryPage
          snapshot={snapshot}
          role={activeRole}
          onUpdateSupplier={async (id, payload) => {
            try {
              const res = await api.updateSupplier(id, payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Supplier status updated.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update supplier.');
              throw err;
            }
          }}
          onCreateInventory={async (payload) => {
            const res = await api.createInventory(payload, actor);
            setSnapshot(res.snapshot);
            showToast('success', 'New inventory batch added.');
          }}
          onUpdateInventory={async (id, payload) => {
            const res = await api.updateInventory(id, payload, actor);
            setSnapshot(res.snapshot);
            showToast('success', 'Inventory updated.');
          }}
        />
      )}

      {activePage === 'fleet' && (
        <FleetPage
          snapshot={snapshot}
          role={activeRole}
          onCreateVehicle={async (payload) => {
            const res = await api.createVehicle(payload, actor);
            setSnapshot(res.snapshot);
            showToast('success', 'Vehicle registered.');
          }}
          onUpdateVehicle={async (id, payload) => {
            try {
              const res = await api.updateVehicle(id, payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Vehicle status updated.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update vehicle.');
            }
          }}
          onUpdateRoute={async (id, payload) => {
            try {
              const res = await api.updateRoute(id, payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Route condition updated.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update route.');
            }
          }}
        />
      )}

      {activePage === 'tower' && (
        <ControlTowerPage
          snapshot={snapshot}
          role={activeRole}
          onUpdateDeliveryStatus={async (id: string, status: DeliveryStatus, notes: string) => {
            try {
              const res = await api.updateDeliveryStatus(id, status, notes, actor);
              setSnapshot(res.snapshot);
              showToast('success', `Delivery ${id} updated to ${status}.`);
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Delivery status update failed.');
            }
          }}
        />
      )}

      {activePage === 'activity' && <ActivityPage snapshot={snapshot} />}

      {activePage === 'settings' && (
        <SettingsPage
          snapshot={snapshot}
          role={activeRole}
          onUpdateIncident={async (payload) => {
            try {
              const res = await api.updateIncident(payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Incident settings and simulated clock updated.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update incident.');
            }
          }}
          onAddWeather={async (payload) => {
            try {
              const res = await api.addWeatherUpdate(payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Simulated weather update published.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to add weather update.');
            }
          }}
          onUpdateRoute={async (id, payload) => {
            try {
              const res = await api.updateRoute(id, payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Route condition changed. Regenerate Dispatch Plan to see replanning.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update route.');
            }
          }}
          onSimulateDelay={async (payload) => {
            try {
              const res = await api.simulateDelay(payload, actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Simulated delivery delay logged.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to simulate delay.');
            }
          }}
          onResetDemo={async () => {
            try {
              const res = await api.resetDemo(actor);
              setSnapshot(res.snapshot);
              showToast('success', 'Demo database reset to Riverbend Flood Response baseline.');
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to reset demo data.');
            }
          }}
        />
      )}

      <RequestModal
        open={requestModalOpen}
        editingRequest={editingRequest}
        zones={snapshot.zones}
        defaultRequiredBy={snapshot.incident.simulated_time}
        onClose={() => setRequestModalOpen(false)}
        onSave={handleSaveRequest}
      />
    </Layout>
  );
}
