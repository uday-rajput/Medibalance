import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSearchParams } from 'react-router-dom';
import { Activity, BrainCircuit, Play, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { SCENARIO_OPTIONS } from '../constants.js';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { WaitComparisonChart, UnmetDemandChart, UtilizationChart, ReasonCodesChart } from '../components/Charts.jsx';
import { Badge, Card, DataTable, ErrorState, Field, Loading, PageHeader, StatCard, Tabs } from '../components/UI.jsx';

const simSchema = z.object({
  scenarioKey: z.enum(SCENARIO_OPTIONS.map((s) => s.key)),
  surgeCount: z.coerce.number().int().min(1).max(200),
  seed: z.coerce.number().int().min(0).max(2147483647),
  horizonMinutes: z.coerce.number().int().min(15).max(1440),
  includeExistingPatients: z.boolean(),
  generateAiExplanation: z.boolean(),
});

export default function SimulatorPage() {
  const { canWrite } = useAuth();
  const { success, error } = useToast();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') || 'configure');
  const [activeSim, setActiveSim] = useState(null);
  const [busy, setBusy] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [explanation, setExplanation] = useState(null);

  const { data: presets } = useFetch(() => api.scenarioPresets(), []);
  const { data: history, loading: historyLoading, error: historyError, reload: reloadHistory } = useFetch(() => api.simulations({ limit: 50 }), []);
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(simSchema),
    defaultValues: {
      scenarioKey: 'moderate_surge', surgeCount: 30, seed: 7,
      horizonMinutes: 480, includeExistingPatients: false, generateAiExplanation: false,
    },
  });
  const scenarioKey = watch('scenarioKey');
  const selectedPreset = presets?.items?.find((p) => p.key === scenarioKey);

  useEffect(() => {
    const t = params.get('tab');
    if (t && ['configure', 'comparison', 'history'].includes(t)) setTab(t);
  }, [params]);

  const changeTab = (next) => {
    setTab(next);
    setParams(next === 'configure' ? {} : { tab: next }, { replace: true });
  };

  const onRun = async (values) => {
    setBusy(true);
    setExplanation(null);
    try {
      const sim = await api.runSimulation(values);
      setActiveSim(sim);
      success('Deterministic Fixed vs Smart surge simulation completed (advisory).');
      reloadHistory();
      if (values.generateAiExplanation) {
        setAiLoading(true);
        try {
          setExplanation(await api.explainSimulation(sim._id));
        } catch {
          // AI explanation is optional.
        } finally {
          setAiLoading(false);
        }
      }
      changeTab('comparison');
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const loadSimulation = async (id) => {
    try {
      const sim = await api.simulation(id);
      setActiveSim(sim);
      setExplanation(sim.aiExplanation ?? null);
      changeTab('comparison');
    } catch (err) {
      error(err.message);
    }
  };

  const explain = async () => {
    if (!activeSim) return;
    setAiLoading(true);
    try {
      setExplanation(await api.explainSimulation(activeSim._id));
      success('Advisory AI explanation updated.');
    } catch (err) {
      error(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const removeSimulation = async (item) => {
    if (!window.confirm(`Delete simulation "${item.name}"?`)) return;
    try {
      await api.deleteSimulation(item._id);
      success('Simulation deleted.');
      if (activeSim?._id === item._id) setActiveSim(null);
      reloadHistory();
    } catch (err) {
      error(err.message);
    }
  };

  const comparison = activeSim?.comparison;
  const summary = activeSim?.results;

  return (
    <>
      <PageHeader
        title="Surge Simulator"
        subtitle="Introduce a synthetic surge and compare Fixed FIFO vs Smart fictional-priority allocation on identical capacity"
        actions={<button type="button" className="btn-secondary" onClick={reloadHistory}><RefreshCw className="h-4 w-4" /> Refresh</button>}
      />
      <AdvisoryBanner />
      <Tabs active={tab} onChange={changeTab} tabs={[
        { key: 'configure', label: 'Configure Surge' },
        { key: 'comparison', label: 'Fixed vs Smart Comparison' },
        { key: 'history', label: `Simulation History (${history?.total ?? 0})` },
      ]} />

      {tab === 'configure' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card title="Simulation Configuration" subtitle="Deterministic by scenario + seed; never mutates live inventory" className="lg:col-span-2">
            {!canWrite ? (
              <p className="text-sm text-slate-600">Your viewer role can inspect simulations but cannot run new ones.</p>
            ) : (
              <form onSubmit={handleSubmit(onRun)} className="space-y-4">
                <Field label="Surge scenario" error={errors.scenarioKey?.message}>
                  <select className="input" {...register('scenarioKey')}>
                    {SCENARIO_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </Field>
                {selectedPreset && (
                  <div className="rounded-lg border border-navy-100 bg-navy-50 p-3 text-xs text-navy-800">
                    <p className="font-semibold">{selectedPreset.name}</p>
                    <p className="mt-1">{selectedPreset.description}</p>
                    {Object.keys(selectedPreset.capacityAdjustments ?? {}).length > 0 && (
                      <p className="mt-1 text-slate-600">Capacity adjustments: {Object.entries(selectedPreset.capacityAdjustments).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ')}</p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field label="Synthetic surge cases" error={errors.surgeCount?.message}>
                    <input type="number" min="1" max="200" className="input" {...register('surgeCount')} />
                  </Field>
                  <Field label="Seed" error={errors.seed?.message}>
                    <input type="number" min="0" className="input" {...register('seed')} />
                  </Field>
                  <Field label="Horizon (minutes)" error={errors.horizonMinutes?.message}>
                    <input type="number" min="15" max="1440" className="input" {...register('horizonMinutes')} />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-5 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" {...register('includeExistingPatients')} /> Include existing synthetic patients
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" {...register('generateAiExplanation')} /> Generate AI explanation (optional)
                  </label>
                </div>
                <button type="submit" disabled={busy} className="btn-accent">
                  <Play className="h-4 w-4" /> {busy ? 'Simulating…' : 'Run Fixed vs Smart Simulation'}
                </button>
              </form>
            )}
          </Card>

          <Card title="Demo Scenarios" subtitle="Reproducible PS-19 demonstration presets">
            <div className="space-y-2">
              {[
                { name: 'Baseline Comparison', scenarioKey: 'moderate_surge', surgeCount: 30, seed: 7, note: 'Balanced Fixed vs Smart' },
                { name: 'ICU Bottleneck', scenarioKey: 'icu_surge', surgeCount: 45, seed: 101, note: 'NO_ICU_BED reason codes' },
                { name: 'Staff Shortage', scenarioKey: 'staff_shortage', surgeCount: 35, seed: 22, note: 'NO_COMPATIBLE_DOCTOR / NURSE' },
                { name: 'Equipment Shortage', scenarioKey: 'equipment_shortage', surgeCount: 35, seed: 33, note: 'EQUIPMENT_SHORTAGE' },
              ].map((demo) => (
                <button
                  key={demo.name}
                  type="button"
                  disabled={!canWrite || busy}
                  onClick={() => {
                    setValue('scenarioKey', demo.scenarioKey);
                    setValue('surgeCount', demo.surgeCount);
                    setValue('seed', demo.seed);
                    success(`Loaded "${demo.name}" preset. Click Run Simulation.`);
                  }}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-teal-400 hover:bg-teal-50/40 disabled:opacity-50"
                >
                  <p className="text-sm font-semibold text-navy-800">{demo.name}</p>
                  <p className="text-xs text-slate-500">{demo.note}</p>
                  <p className="mt-1 font-mono text-[11px] text-teal-700">{demo.scenarioKey} · {demo.surgeCount} cases · seed {demo.seed}</p>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'comparison' && (
        !activeSim ? (
          <Card title="No simulation selected">
            <p className="text-sm text-slate-600">Run a surge simulation or open one from the history below to compare Fixed vs Smart results.</p>
            <button type="button" onClick={() => changeTab('configure')} className="btn-accent mt-4"><Activity className="h-4 w-4" /> Configure Simulation</button>
          </Card>
        ) : (
          <div className="space-y-5">
            <Card title={activeSim.name} subtitle={`${activeSim.scenarioKey} · seed ${activeSim.seed} · horizon ${activeSim.horizonMinutes} min · advisory only`}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Avg Wait (Fixed → Smart)" value={`${comparison.avgWaitMinutes.fixed} → ${comparison.avgWaitMinutes.smart} min`} sublabel={`${comparison.avgWaitMinutes.improvementPct}% change`} tone="teal" />
                <StatCard label="Unmet Demand (Fixed → Smart)" value={`${comparison.unmetDemandPct.fixed}% → ${comparison.unmetDemandPct.smart}%`} sublabel={`${comparison.unmetDemandCount.delta} count delta`} tone="amber" />
                <StatCard label="Overall Utilisation" value={`${summary.fixed.utilization.overall}% → ${summary.smart.utilization.overall}%`} sublabel="Fixed → Smart" />
                <StatCard label="Cases Simulated" value={summary.smart.summary.totalPatients} sublabel="Identical cohort & capacity for both strategies" />
              </div>
              <p className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{comparison.advisorySummary}</p>
            </Card>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card title="Waiting Time Comparison" subtitle="Average, median and 90th percentile waiting minutes">
                <WaitComparisonChart comparison={comparison} />
              </Card>
              <Card title="Resource Utilisation Comparison" subtitle="Beds, ICU beds, staff and equipment occupancy">
                <UtilizationChart utilization={{ fixed: summary.fixed.utilization, smart: summary.smart.utilization }} />
              </Card>
              <Card title="Met vs Unmet Demand" subtitle="Synthetic cases allocated within the simulation horizon">
                <UnmetDemandChart summary={summary} />
              </Card>
              <Card title="Smart Blocking Reason Codes" subtitle="Structured reasons for unallocated synthetic cases">
                <ReasonCodesChart byReasonCode={summary.smart.unmetDemand.byReasonCode} />
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card title="Bottleneck Alerts" subtitle="Threshold breaches detected deterministically">
                {activeSim.alerts?.length ? (
                  <ul className="space-y-2">
                    {activeSim.alerts.map((alert, idx) => (
                      <li key={idx} className={`rounded-lg border p-3 text-xs ${alert.severity === 'critical' ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                        <div className="flex items-center gap-2"><Badge color={alert.severity === 'critical' ? 'red' : 'amber'}>{alert.severity}</Badge><Badge color="navy">{alert.strategy}</Badge></div>
                        <p className="mt-1.5">{alert.message}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-slate-500">No capacity thresholds exceeded in this scenario.</p>}
              </Card>

              <Card
                title="AI Advisory Explanation"
                subtitle="Explains deterministic results only — never diagnoses, triages or allocates"
                actions={<button type="button" onClick={explain} disabled={aiLoading} className="btn-secondary"><BrainCircuit className="h-4 w-4" /> {aiLoading ? 'Explaining…' : explanation ? 'Refresh' : 'Explain Results'}</button>}
              >
                {explanation ? (
                  <div className="space-y-3 text-sm">
                    <Badge color={explanation.source === 'gemini' ? 'teal' : 'slate'}>{explanation.source === 'gemini' ? 'Gemini (server-side)' : 'Deterministic fallback'}</Badge>
                    <p className="text-slate-700">{explanation.summary}</p>
                    <div>
                      <p className="label">Bottlenecks</p>
                      <ul className="list-disc pl-5 text-xs text-slate-600">{(explanation.bottlenecks ?? []).map((b, i) => <li key={i}>{b}</li>)}</ul>
                    </div>
                    <div>
                      <p className="label">Capacity suggestions (advisory)</p>
                      <ul className="list-disc pl-5 text-xs text-slate-600">{(explanation.recommendations ?? []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                    </div>
                    <p className="text-xs text-slate-500">{explanation.unmetDemandExplanation}</p>
                  </div>
                ) : <p className="text-sm text-slate-500">Request an advisory explanation of the comparison metrics above.</p>}
              </Card>
            </div>
          </div>
        )
      )}

      {tab === 'history' && (
        <Card title="Simulation History" subtitle="All runs are advisory and reproducible from scenario, seed and inventory snapshot">
          {historyLoading ? <Loading /> : historyError ? <ErrorState message={historyError} onRetry={reloadHistory} /> : (
            <DataTable
              columns={[
                { key: 'name', header: 'Simulation', render: (r) => <span className="font-medium text-navy-800">{r.name}</span> },
                { key: 'scenarioKey', header: 'Scenario', render: (r) => <Badge color="navy">{r.scenarioKey.replaceAll('_', ' ')}</Badge> },
                { key: 'seed', header: 'Seed' },
                { key: 'comparison', header: 'Avg Wait (Fixed → Smart)', render: (r) => `${r.comparison?.avgWaitMinutes?.fixed ?? '—'} → ${r.comparison?.avgWaitMinutes?.smart ?? '—'} min` },
                { key: 'unmet', header: 'Unmet (Fixed → Smart)', render: (r) => `${r.comparison?.unmetDemandPct?.fixed ?? '—'}% → ${r.comparison?.unmetDemandPct?.smart ?? '—'}%` },
                { key: 'createdAt', header: 'Created', render: (r) => new Date(r.createdAt).toLocaleString() },
                { key: 'actions', header: 'Actions', render: (r) => (
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => loadSimulation(r._id)} className="text-xs font-medium text-teal-700 hover:underline">Open</button>
                    {canWrite && <button type="button" onClick={() => removeSimulation(r)} className="text-red-600 hover:text-red-800" aria-label={`Delete ${r.name}`}><Trash2 className="h-4 w-4" /></button>}
                  </div>
                ) },
              ]}
              rows={history?.items ?? []}
              emptyTitle="No simulation history"
              emptyDescription="Run a surge simulation to create the first advisory comparison."
            />
          )}
        </Card>
      )}
    </>
  );
}
