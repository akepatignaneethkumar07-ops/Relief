import React, { useState } from 'react';
import {
  Activity,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  Radio,
  Settings,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import type { Incident, User, UserRole } from '../../shared/types.ts';
import { formatSimTime } from '../lib/format.ts';

export type NavPageId =
  | 'dashboard'
  | 'requests'
  | 'inventory'
  | 'fleet'
  | 'tower'
  | 'activity'
  | 'settings';

export const NAV_ITEMS: Array<{ id: NavPageId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Operations Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'requests', label: 'Relief Requests', shortLabel: 'Requests', icon: ClipboardList },
  { id: 'inventory', label: 'Suppliers & Inventory', shortLabel: 'Inventory', icon: Package },
  { id: 'fleet', label: 'Vehicles & Routes', shortLabel: 'Fleet', icon: Truck },
  { id: 'tower', label: 'Delivery Control Tower', shortLabel: 'Control Tower', icon: Radio },
  { id: 'activity', label: 'Agent Activity', shortLabel: 'Activity', icon: Activity },
  { id: 'settings', label: 'Settings / Demo Data', shortLabel: 'Settings', icon: Settings },
];

interface LayoutProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  incident: Incident;
  users: User[];
  activeRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  toast: { type: 'success' | 'error'; message: string } | null;
  onDismissToast: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activePage,
  onNavigate,
  incident,
  users,
  activeRole,
  onRoleChange,
  toast,
  onDismissToast,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentUser = users.find((u) => u.role === activeRole);

  const handleNavClick = (id: NavPageId) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="ops-canvas-bg flex min-h-screen text-slate-900">
      {/* Persistent Desktop Sidebar (Deep Navy) */}
      <aside className="ops-sidebar-surface hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 text-slate-100 border-r border-slate-800/90">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-600 text-white shadow-xs">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            ReliefLink Swarm
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors text-left focus-visible:outline-2 focus-visible:outline-teal-500 ${
                  isActive
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-4 py-3.5 text-xs text-slate-400">
          <div className="font-medium text-slate-200">Explainable Demo Workflow</div>
          <div className="mt-0.5 leading-relaxed">
            Human coordinator approval required before any dispatch.
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-slate-900 text-slate-100">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <span className="text-base font-bold text-white">ReliefLink Swarm</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1.5 text-slate-300 hover:bg-slate-800"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-left ${
                      isActive
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex items-center justify-center rounded-md border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {incident.name}
                  </span>
                  <span className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 whitespace-nowrap">
                    SIMULATED DATA
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span>Sim Time: {formatSimTime(incident.simulated_time)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans">{incident.region}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="User Role Switcher">
                <button
                  type="button"
                  onClick={() => onRoleChange('Coordinator')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeRole === 'Coordinator'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Coordinator
                </button>
                <button
                  type="button"
                  onClick={() => onRoleChange('Viewer')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeRole === 'Viewer'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Viewer
                </button>
              </div>
              <div className="hidden sm:block text-right">
                <div className="text-xs font-medium text-slate-900">
                  {currentUser?.name ?? activeRole}
                </div>
                <div className="text-xs text-slate-500">
                  {activeRole === 'Coordinator' ? 'Full Dispatch Access' : 'Read-Only Access'}
                </div>
              </div>
            </div>
          </div>

          {activeRole === 'Viewer' && (
            <div className="border-t border-slate-200 bg-slate-100 px-4 py-1.5 text-xs text-slate-700 sm:px-6">
              Viewer mode active — editing records, generating plans, and approving or cancelling deliveries are disabled.
            </div>
          )}
        </header>

        {/* Feedback Toast */}
        {toast && (
          <div className="mx-4 mt-4 sm:mx-6">
            <div
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={onDismissToast}
                className="ml-4 rounded p-1 hover:bg-black/5"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
