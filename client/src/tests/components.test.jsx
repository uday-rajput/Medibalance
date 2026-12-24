import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AdvisoryBanner, { ADVISORY_TEXT } from '../components/AdvisoryBanner.jsx';
import { Badge, DataTable, EmptyState, ErrorState, Loading, Tabs, StatCard } from '../components/UI.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import OverviewPage from '../pages/OverviewPage.jsx';
import SimulatorPage from '../pages/SimulatorPage.jsx';
import { api } from '../api/client.js';

function withProviders(ui, route = '/') {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('advisory and UI primitives', () => {
  it('always displays the fictional-priority advisory notice', () => {
    render(<AdvisoryBanner />);
    expect(screen.getByRole('note')).toHaveTextContent('not medically validated triage');
    expect(screen.getByRole('note')).toHaveTextContent('synthetic');
    expect(ADVISORY_TEXT).toContain('Advisory simulation only');
  });

  it('renders loading, empty, error/retry, badges, stat cards and data tables', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<Loading label="Fetching metrics" />);
    expect(screen.getByRole('status')).toHaveTextContent('Fetching metrics');

    rerender(<EmptyState title="Nothing here" description="Seed first" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Seed first')).toBeInTheDocument();

    rerender(<ErrorState message="API offline" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('API offline');
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<><Badge color="amber">fictional</Badge><StatCard label="Beds" value="12 / 16" /></>);
    expect(screen.getByText('fictional')).toBeInTheDocument();
    expect(screen.getByText('12 / 16')).toBeInTheDocument();

    rerender(<DataTable columns={[{ key: 'name', header: 'Name' }]} rows={[{ _id: '1', name: 'Synthetic A' }]} />);
    expect(screen.getByText('Synthetic A')).toBeInTheDocument();
  });

  it('switches tabs via role=tab', async () => {
    const TabHost = () => {
      const [active, setActive] = React.useState('one');
      return <><Tabs active={active} onChange={setActive} tabs={[{ key: 'one', label: 'First' }, { key: 'two', label: 'Second' }]} /><p>Active: {active}</p></>;
    };
    render(<TabHost />);
    expect(screen.getByText('Active: one')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Second' }));
    expect(screen.getByText('Active: two')).toBeInTheDocument();
  });
});

describe('LoginPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'login').mockResolvedValue({
      token: 'test-token',
      user: { id: '1', name: 'Demo Administrator', email: 'admin@medibalance.local', role: 'admin' },
    });
    vi.spyOn(api, 'me').mockRejectedValue({ message: 'No session' });
  });

  it('validates inputs and reveals demo credentials', async () => {
    withProviders(<LoginPage />);
    expect(screen.getByText('MediBalance')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /show local demo credentials/i }));
    expect(screen.getByText('admin@medibalance.local')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Admin admin@medibalance.local/i }));
    expect(screen.getByDisplayValue('admin@medibalance.local')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(screen.getByDisplayValue('MediBalance@2026')).toHaveAttribute('type', 'text');
  });

  it('submits valid credentials to the API', async () => {
    withProviders(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'admin@medibalance.local');
    await userEvent.type(screen.getByLabelText('Password'), 'MediBalance@2026');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(api.login).toHaveBeenCalledWith({ email: 'admin@medibalance.local', password: 'MediBalance@2026' }));
  });
});

describe('OverviewPage', () => {
  it('renders live KPIs, utilisation panel and recent simulations', async () => {
    vi.spyOn(api, 'dashboard').mockResolvedValue({
      patients: { total: 12, synthetic: 12 },
      availability: {
        beds: { available: 10, total: 16 }, icu: { available: 3, total: 4 },
        staff: { available: 10, total: 12, doctors: 4, nurses: 8 },
        equipment: { available: 20, total: 24 },
      },
      latestSimulation: {
        id: 'sim1', name: 'Moderate Surge', scenarioKey: 'moderate_surge', createdAt: '2026-01-01T00:00:00Z',
        fixed: { avgWaitMinutes: 90, unmetDemandPct: 20 }, smart: { avgWaitMinutes: 60, unmetDemandPct: 10 },
        comparison: { avgWaitMinutes: { delta: -30 } },
        utilization: { overall: 72, beds: { overall: 75, icu: 90, general: 68 }, staff: { overall: 70, doctor: 80, nurse: 65 }, equipment: { overall: 66 } },
        unmetDemand: { count: 3, rate: 10 },
        alerts: [],
      },
      waitingList: { count: 2 },
      recentSimulations: [{
        id: 'sim1', name: 'Moderate Surge', scenarioKey: 'moderate_surge', seed: 7,
        createdAt: '2026-01-01T00:00:00Z', fixedAvgWait: 90, smartAvgWait: 60, fixedUnmetPct: 20, smartUnmetPct: 10,
      }],
      bottleneckAlerts: [],
      seeded: true,
      advisory: true,
      disclaimer: 'Advisory only',
    });

    withProviders(<OverviewPage />);
    expect(await screen.findByText('Hospital Overview')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('10 / 16')).toBeInTheDocument();
    expect(screen.getAllByText('Moderate Surge').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /run surge simulation/i })).toHaveAttribute('href', '/simulator');
    expect(screen.getByRole('note')).toHaveTextContent('not medically validated triage');
  });

  it('shows an error state with retry when the API fails', async () => {
    const spy = vi.spyOn(api, 'dashboard').mockRejectedValueOnce({ message: 'API offline' }).mockResolvedValueOnce({
      patients: { total: 0 }, availability: { beds: { available: 0, total: 0 }, icu: { available: 0, total: 0 }, staff: { available: 0, total: 0, doctors: 0, nurses: 0 }, equipment: { available: 0, total: 0 } },
      waitingList: { count: 0 }, recentSimulations: [], bottleneckAlerts: [], seeded: false, latestSimulation: null,
    });
    withProviders(<OverviewPage />);
    expect(await screen.findByText('API offline')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Hospital Overview')).toBeInTheDocument();
  });
});

describe('SimulatorPage', () => {
  const mockSimulation = {
    _id: 'sim-1',
    name: 'ICU Surge — 30 cases (seed 7)',
    scenarioKey: 'icu_surge',
    seed: 7,
    horizonMinutes: 480,
    advisory: true,
    comparison: {
      avgWaitMinutes: { fixed: 120, smart: 70, delta: -50, improvementPct: 41.67 },
      medianWaitMinutes: { fixed: 90, smart: 55 },
      p90WaitMinutes: { fixed: 240, smart: 150 },
      unmetDemandPct: { fixed: 40, smart: 25 },
      unmetDemandCount: { fixed: 12, smart: 8, delta: -4 },
      advisorySummary: 'Smart reduced average waiting time under fictional priorities.',
    },
    results: {
      fixed: { summary: { totalPatients: 30, allocatedCount: 18, unallocatedCount: 12 }, utilization: { overall: 70, beds: { overall: 70, icu: 100, general: 60 }, staff: { overall: 65, doctor: 70, nurse: 60 }, equipment: { overall: 60 } }, unmetDemand: { count: 12, rate: 40, byReasonCode: { NO_ICU_BED: 12 } } },
      smart: { summary: { totalPatients: 30, allocatedCount: 22, unallocatedCount: 8 }, utilization: { overall: 75, beds: { overall: 75, icu: 100, general: 68 }, staff: { overall: 72, doctor: 75, nurse: 68 }, equipment: { overall: 65 } }, unmetDemand: { count: 8, rate: 25, byReasonCode: { NO_ICU_BED: 8 } } },
    },
    alerts: [{ severity: 'critical', strategy: 'smart', message: 'ICU beds at 100%.' }],
  };

  beforeEach(() => {
    localStorage.setItem('medibalance.token', 'test-token');
    vi.spyOn(api, 'me').mockResolvedValue({ id: '1', name: 'Demo Administrator', email: 'admin@medibalance.local', role: 'admin' });
    vi.spyOn(api, 'scenarioPresets').mockResolvedValue({ items: [] });
    vi.spyOn(api, 'simulations').mockResolvedValue({ items: [mockSimulation], total: 1 });
    vi.spyOn(api, 'runSimulation').mockResolvedValue(mockSimulation);
  });

  it('runs a surge simulation from login state and renders Fixed vs Smart comparison', async () => {
    withProviders(<SimulatorPage />, '/simulator');
    expect(await screen.findByText('Surge Simulator')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /run fixed vs smart simulation/i }));
    expect(await screen.findByText('120 → 70 min')).toBeInTheDocument();
    expect(screen.getByText(/Smart reduced average waiting time/i)).toBeInTheDocument();
    expect(screen.getByText('ICU beds at 100%.')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('not medically validated triage');
    expect(api.runSimulation).toHaveBeenCalledWith(expect.objectContaining({ scenarioKey: 'moderate_surge', surgeCount: 30, seed: 7 }));
  });
});
