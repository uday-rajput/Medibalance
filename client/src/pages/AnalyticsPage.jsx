import React, { useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { Badge, Card, DataTable, ErrorState, Loading, PageHeader, StatCard, Tabs, priorityColor } from '../components/UI.jsx';
import { ReasonCodesChart, TrendChart, UnmetDemandChart, UtilizationChart, WaitComparisonChart } from '../components/Charts.jsx';
import { formatReason } from '../constants.js';

export default function AnalyticsPage() {
  const [simulationId, setSimulationId] = useState('');
  const [tab, setTab] = useState('waiting');
  const query = simulationId ? { simulationId } : {};
  const { data: history } = useFetch(() => api.simulations({ limit: 50 }), []);
  const { data, loading, error, reload } = useFetch(
    () => Promise.all([
      api.analytics('overview', query),
      api.analytics('waiting-times', query),
      api.analytics('utilization', query),
      api.analytics('unmet-demand', query),
      api.analytics('trend'),
    ]),
    [simulationId],
  );

  if (loading) return <Loading label="Loading analytics…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const [overview, waiting, utilization, unmet, trend] = data;

  const byPriorityRows = Object.entries({ ...waiting.fixed.byPriority, ...waiting.smart.byPriority }).reduce((acc, [code]) => {
    acc.push({
      priority: code,
      fixedAvgWait: waiting.fixed.byPriority[code]?.avgWaitMinutes ?? 0,
      smartAvgWait: waiting.smart.byPriority[code]?.avgWaitMinutes ?? 0,
      fixedUnallocated: waiting.fixed.byPriority[code]?.unallocated ?? 0,
      smartUnallocated: waiting.smart.byPriority[code]?.unallocated ?? 0,
    });
    return acc;
  }, []);

  return (
    <>
      <PageHeader
        title="Analytics"
        subtitle="Waiting times, resource utilisation, unmet demand and historical trends — advisory synthetic results"
        actions={
          <>
            <div className="w-64">
              <select
                aria-label="Select simulation"
                className="input"
                value={simulationId}
                onChange={(e) => setSimulationId(e.target.value)}
              >
                <option value="">Latest simulation</option>
                {(history?.items ?? []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <button type="button" className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" /> Refresh</button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Avg Wait Improvement" value={`${overview.comparison.avgWaitMinutes.delta} min`} sublabel={`Fixed ${overview.comparison.avgWaitMinutes.fixed} → Smart ${overview.comparison.avgWaitMinutes.smart}`} tone="teal" />
        <StatCard label="Unmet Demand Delta" value={`${overview.comparison.unmetDemandCount.delta} cases`} sublabel={`Fixed ${overview.comparison.unmetDemandPct.fixed}% → Smart ${overview.comparison.unmetDemandPct.smart}%`} tone="amber" />
        <StatCard label="Smart Overall Utilisation" value={`${overview.summary.smart.utilization?.overall ?? overview.utilization.smart.overall}%`} sublabel={`Fixed ${overview.utilization.fixed.overall}%`} />
        <StatCard label="Simulation" value={overview.scenarioKey.replaceAll('_', ' ')} sublabel={overview.name} />
      </div>

      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'waiting', label: 'Waiting Times' },
        { key: 'utilization', label: 'Utilisation' },
        { key: 'unmet', label: 'Unmet Demand' },
        { key: 'trend', label: 'Historical Trend' },
      ]} />

      {tab === 'waiting' && (
        <div className="space-y-5">
          <Card title="Waiting-Time Distribution — Fixed vs Smart" subtitle="Average, median and P90 waiting minutes">
            <WaitComparisonChart comparison={waiting.comparison} />
          </Card>
          <Card title="Waiting Time by Fictional Priority" subtitle="Fictional categories are not medically validated triage">
            <DataTable
              columns={[
                { key: 'priority', header: 'Fictional Priority', render: (r) => <Badge color={priorityColor(r.priority)}>{r.priority}</Badge> },
                { key: 'fixedAvgWait', header: 'Fixed Avg Wait', render: (r) => `${r.fixedAvgWait} min` },
                { key: 'smartAvgWait', header: 'Smart Avg Wait', render: (r) => `${r.smartAvgWait} min` },
                { key: 'fixedUnallocated', header: 'Fixed Unmet' },
                { key: 'smartUnallocated', header: 'Smart Unmet' },
              ]}
              rows={byPriorityRows}
            />
          </Card>
        </div>
      )}

      {tab === 'utilization' && (
        <div className="space-y-5">
          <Card title="Bed, Staff and Equipment Utilisation" subtitle="Percentage of available capacity used over the simulated horizon">
            <UtilizationChart utilization={{ fixed: utilization.fixed, smart: utilization.smart }} />
          </Card>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {['fixed', 'smart'].map((strategy) => (
              <Card key={strategy} title={`${strategy.toUpperCase()} Utilisation Breakdown`}>
                <dl className="space-y-2 text-sm">
                  {[
                    ['Overall', utilization[strategy].overall],
                    ['Beds overall', utilization[strategy].beds.overall],
                    ['ICU beds', utilization[strategy].beds.icu],
                    ['General beds', utilization[strategy].beds.general],
                    ['Staff overall', utilization[strategy].staff.overall],
                    ['Doctors', utilization[strategy].staff.doctor],
                    ['Nurses', utilization[strategy].staff.nurse],
                    ['Equipment overall', utilization[strategy].equipment.overall],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between border-b border-slate-100 py-1.5">
                      <dt className="text-slate-600">{label}</dt>
                      <dd className="font-semibold text-navy-800">{value}%</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'unmet' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Met vs Unmet Demand" subtitle="Synthetic cases allocated vs unallocated within horizon">
            <UnmetDemandChart summary={overview.summary} />
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Fixed unmet</p><p className="font-bold text-navy-800">{unmet.fixed.count} ({unmet.fixed.rate}%)</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Smart unmet</p><p className="font-bold text-navy-800">{unmet.smart.count} ({unmet.smart.rate}%)</p></div>
            </div>
          </Card>
          <Card title="Blocking Reason Codes (Smart)" subtitle="Why synthetic cases could not be allocated">
            <ReasonCodesChart byReasonCode={unmet.smartReasonCodes} />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(unmet.smartReasonCodes).map(([code, count]) => (
                <Badge key={code} color="amber">{formatReason(code)}: {count}</Badge>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'trend' && (
        <Card title="Simulation Trend" subtitle="Average waiting time across recent advisory simulations" actions={<BarChart3 className="h-4 w-4 text-teal-600" />}>
          <TrendChart items={trend.items} />
          <div className="mt-4">
            <DataTable
              columns={[
                { key: 'name', header: 'Simulation' },
                { key: 'scenarioKey', header: 'Scenario', render: (r) => <Badge color="navy">{r.scenarioKey.replaceAll('_', ' ')}</Badge> },
                { key: 'fixedAvgWait', header: 'Fixed Avg Wait', render: (r) => `${r.fixedAvgWait} min` },
                { key: 'smartAvgWait', header: 'Smart Avg Wait', render: (r) => `${r.smartAvgWait} min` },
                { key: 'fixedUnmetPct', header: 'Fixed Unmet', render: (r) => `${r.fixedUnmetPct}%` },
                { key: 'smartUnmetPct', header: 'Smart Unmet', render: (r) => `${r.smartUnmetPct}%` },
              ]}
              rows={trend.items}
            />
          </div>
        </Card>
      )}
    </>
  );
}
