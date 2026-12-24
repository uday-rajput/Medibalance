import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, BedDouble, Clock, HeartPulse, Package,
  Stethoscope, Users, UserPlus,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { Badge, Card, DataTable, EmptyState, ErrorState, Loading, PageHeader, StatCard, statusColor } from '../components/UI.jsx';
import { UtilizationChart } from '../components/Charts.jsx';

export default function OverviewPage() {
  const { canWrite } = useAuth();
  const { success, error } = useToast();
  const { data, loading, error: fetchError, reload } = useFetch(() => api.dashboard(), []);

  const seedInventory = async () => {
    try {
      const res = await api.seedResources();
      success(`Seeded ${res.seeded} demonstration resources.`);
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  if (loading) return <Loading label="Loading hospital overview…" />;
  if (fetchError) return <ErrorState message={fetchError} onRetry={reload} />;
  if (!data) return null;

  const latest = data.latestSimulation;
  const a = data.availability;

  return (
    <>
      <PageHeader
        title="Hospital Overview"
        subtitle="Live demonstration inventory, waiting list, and latest Fixed vs Smart surge comparison"
        actions={
          <>
            {canWrite && !data.seeded && (
              <button type="button" onClick={seedInventory} className="btn-secondary">
                <Stethoscope className="h-4 w-4" /> Seed Demo Inventory
              </button>
            )}
            <Link to="/simulator" className="btn-accent"><Activity className="h-4 w-4" /> Run Surge Simulation</Link>
          </>
        }
      />
      <AdvisoryBanner />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Synthetic Patients" value={data.patients.total} sublabel="Fictional demonstration cases" icon={Users} />
        <StatCard label="Available Beds" value={`${a.beds.available} / ${a.beds.total}`} sublabel={`ICU: ${a.icu.available} / ${a.icu.total} free`} icon={BedDouble} tone="teal" />
        <StatCard label="Staff Availability" value={`${a.staff.available} / ${a.staff.total}`} sublabel={`${a.staff.doctors} doctors · ${a.staff.nurses} nurses`} icon={HeartPulse} />
        <StatCard label="Equipment Free" value={`${a.equipment.available} / ${a.equipment.total}`} sublabel="Ventilators, monitors, pumps" icon={Package} tone="teal" />
        <StatCard label="Waiting List" value={data.waitingList.count} sublabel="Pending compatible resources" icon={Clock} tone="amber" />
        <StatCard label="Latest Smart Utilisation" value={latest ? `${latest.utilization?.overall ?? 0}%` : '—'} sublabel={latest ? latest.name : 'No simulations yet'} icon={Activity} />
        <StatCard
          label="Avg Waiting Time"
          value={latest ? `${latest.fixed?.avgWaitMinutes ?? 0} → ${latest.smart?.avgWaitMinutes ?? 0} min` : '—'}
          sublabel="Fixed → Smart"
          icon={Clock}
          tone="teal"
        />
        <StatCard
          label="Unmet Demand"
          value={latest ? `${latest.smart?.unmetDemand?.rate ?? 0}%` : '—'}
          sublabel={latest ? `${latest.smart?.unmetDemand?.count ?? 0} synthetic cases unallocated (Smart)` : 'No simulations yet'}
          icon={AlertTriangle}
          tone="red"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Resource Utilisation — Fixed vs Smart" subtitle="Derived from the latest deterministic surge simulation">
          {latest ? (
            <UtilizationChart utilization={latest.utilization} />
          ) : (
            <EmptyState description="Run a surge simulation to compare resource utilisation between Fixed FIFO and Smart priority allocation." />
          )}
        </Card>

        <Card title="Bottleneck Alerts" subtitle="Application-level capacity pressure from recent simulations" actions={<Link to="/notifications" className="text-xs font-medium text-teal-700 hover:underline">View all →</Link>}>
          {data.bottleneckAlerts.length ? (
            <ul className="space-y-2">
              {data.bottleneckAlerts.map((alert) => (
                <li key={alert._id} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
                  <div><span className="font-semibold">{alert.title}</span><p className="mt-0.5 opacity-90">{alert.message}</p></div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No unread bottleneck alerts" description="Capacity threshold alerts appear here after surge simulations." />
          )}
        </Card>
      </div>

      <Card title="Recent Surge Simulations" subtitle="Every run is deterministic by scenario + seed and advisory only" actions={<Link to="/simulator?tab=history" className="text-xs font-medium text-teal-700 hover:underline">Full history →</Link>}>
        <DataTable
          columns={[
            { key: 'name', header: 'Simulation', render: (r) => <span className="font-medium text-navy-800">{r.name}</span> },
            { key: 'scenarioKey', header: 'Scenario', render: (r) => <Badge color="navy">{r.scenarioKey.replaceAll('_', ' ')}</Badge> },
            { key: 'fixedAvgWait', header: 'Fixed Avg Wait', render: (r) => `${r.fixedAvgWait} min` },
            { key: 'smartAvgWait', header: 'Smart Avg Wait', render: (r) => `${r.smartAvgWait} min` },
            { key: 'fixedUnmetPct', header: 'Fixed Unmet', render: (r) => `${r.fixedUnmetPct}%` },
            { key: 'smartUnmetPct', header: 'Smart Unmet', render: (r) => `${r.smartUnmetPct}%` },
            { key: 'createdAt', header: 'Created', render: (r) => new Date(r.createdAt).toLocaleString() },
            { key: 'status', header: 'Status', render: () => <Badge color={statusColor('completed')}>advisory</Badge> },
          ]}
          rows={data.recentSimulations}
          emptyTitle="No simulations yet"
          emptyDescription="Configure a surge scenario on the Surge Simulator page to generate a Fixed vs Smart comparison."
        />
      </Card>

      {!data.seeded && (
        <Card title="Quick start" subtitle="Populate the demonstration environment">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span>1. Seed inventory</span><span>→</span>
            <span>2. Generate synthetic patients</span><span>→</span>
            <Link to="/simulator" className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"><UserPlus className="h-4 w-4" /> 3. Run a surge simulation</Link>
          </div>
        </Card>
      )}
    </>
  );
}
