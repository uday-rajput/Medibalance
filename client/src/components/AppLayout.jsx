import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BarChart3, Bell, BrainCircuit, FileText, HeartPulse,
  LayoutDashboard, LogOut, Menu, Settings, ShieldAlert, Users,
  ClipboardList, Stethoscope, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge } from './UI.jsx';
import AdvisoryBanner from './AdvisoryBanner.jsx';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/patients', label: 'Patients', icon: Users },
  { to: '/resources', label: 'Resources', icon: Stethoscope },
  { to: '/allocations', label: 'Allocation Center', icon: ClipboardList },
  // { to: '/simulator', label: 'Surge Simulator', icon: Activity },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  // { to: '/ai', label: 'AI Advisor', icon: BrainCircuit },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: notifications } = useFetch(() => api.notifications({ limit: 1 }), [location.pathname]);
  const unread = notifications?.unreadCount ?? 0;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-navy-900/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-800 text-white transition-transform lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-teal-600 p-2"><HeartPulse className="h-5 w-5" /></span>
            <div>
              <span className="block text-base font-bold tracking-tight">MediBalance</span>
              <span className="block text-[10px] uppercase tracking-widest text-teal-200">Advisory Simulation</span>
            </div>
          </div>
          <button type="button" className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3"><Icon className="h-4 w-4" />{label}</span>
              {label === 'Notifications' && unread > 0 && (
                <span className="rounded-full bg-amber-400 px-2 text-xs font-bold text-navy-900">{unread}</span>
              )}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink
              to="/settings?tab=users"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ShieldAlert className="h-4 w-4" /> User Management
            </NavLink>
          )}
        </nav>

        <div className="border-t border-white/10 p-4 text-xs text-slate-300">
          <p className="font-medium text-white">{user?.name}</p>
          <p className="truncate text-slate-300">{user?.email}</p>
          <div className="mt-2 flex items-center justify-between">
            <Badge color="teal">{user?.role}</Badge>
            <button type="button" onClick={handleLogout} className="flex items-center gap-1 text-slate-300 hover:text-white">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-navy-800">Hospital Resource Allocation &amp; Surge Simulation</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Badge color="amber">Advisory Only</Badge>
            <span className="hidden sm:inline">Synthetic cases · Fictional priorities</span>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 lg:px-8">
          <AdvisoryBanner compact />
          <Outlet />
          <footer className="pt-4 text-center text-xs text-slate-400">
            MediBalance · Advisory simulation platform · Not a clinical decision or triage tool
          </footer>
        </main>
      </div>
    </div>
  );
}
