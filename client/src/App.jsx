import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { Loading } from './components/UI.jsx';
import AppLayout from './components/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import PatientsPage from './pages/PatientsPage.jsx';
import ResourcesPage from './pages/ResourcesPage.jsx';
import AllocationCenterPage from './pages/AllocationCenterPage.jsx';
import SimulatorPage from './pages/SimulatorPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import AiAdvisorPage from './pages/AiAdvisorPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

function Protected({ children, adminOnly = false }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loading label="Restoring session…" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<Protected><AppLayout /></Protected>}>
              <Route index element={<OverviewPage />} />
              <Route path="patients" element={<PatientsPage />} />
              <Route path="resources" element={<ResourcesPage />} />
              <Route path="priority" element={<Navigate to="/settings?tab=priority" replace />} />
              <Route path="allocations" element={<AllocationCenterPage />} />
              {/* <Route path="simulator" element={<SimulatorPage />} /> */}
              <Route path="comparison" element={<Navigate to="/simulator?tab=comparison" replace />} />
              <Route path="history" element={<Navigate to="/simulator?tab=history" replace />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              {/* <Route path="ai" element={<AiAdvisorPage />} /> */}
              <Route path="reports" element={<ReportsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="users" element={<Navigate to="/settings?tab=users" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
