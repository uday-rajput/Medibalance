import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, RefreshCw, Shuffle, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { CARE_LEVELS, EQUIPMENT_TYPES, PRIORITY_OPTIONS, SCENARIO_OPTIONS } from '../constants.js';
import { Badge, DataTable, ErrorState, Field, Loading, Modal, PageHeader, priorityColor, statusColor } from '../components/UI.jsx';

const patientFormSchema = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(120),
  priority: z.string().min(2),
  requiredCareLevel: z.enum(CARE_LEVELS),
  requiredEquipment: z.array(z.enum(EQUIPMENT_TYPES)),
  arrivalMinute: z.coerce.number().int().min(0).max(1440),
  estimatedStayMinutes: z.coerce.number().int().min(1).max(1440),
  requiresDoctor: z.boolean(),
  requiresNurse: z.boolean(),
});

const defaultPatient = {
  name: '', priority: 'P3_STANDARD', requiredCareLevel: 'general',
  requiredEquipment: [], arrivalMinute: 0, estimatedStayMinutes: 60,
  requiresDoctor: true, requiresNurse: true,
};

export default function PatientsPage() {
  const { canWrite } = useAuth();
  const { success, error } = useToast();
  const [filters, setFilters] = useState({ status: '', priority: '', careLevel: '' });
  const [showCreate, setShowCreate] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);
  const [busy, setBusy] = useState(false);
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data, loading, error: fetchError, reload } = useFetch(() => api.patients(query), [JSON.stringify(query)]);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({
    resolver: zodResolver(patientFormSchema),
    defaultValues: defaultPatient,
  });
  const equip = watch('requiredEquipment') || [];

  const genForm = useForm({
    defaultValues: { count: 20, seed: 7, scenarioKey: 'moderate_surge' },
  });

  const onCreate = async (values) => {
    setBusy(true);
    try {
      await api.createPatient(values);
      success('Synthetic patient created.');
      setShowCreate(false);
      reset(defaultPatient);
      reload();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onGenerate = async (values) => {
    setBusy(true);
    try {
      const res = await api.generatePatients({
        count: Number(values.count), seed: Number(values.seed), scenarioKey: values.scenarioKey,
      });
      success(`Generated ${res.seeded} synthetic cases (total ${res.total}).`);
      setShowGenerate(false);
      reload();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (patient) => {
    if (!window.confirm(`Delete synthetic patient ${patient.name} (${patient.mrn})?`)) return;
    try {
      await api.deletePatient(patient._id);
      success('Synthetic patient deleted.');
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <>
      <PageHeader
        title="Synthetic Patients"
        subtitle="Predefined fictional priority categories · no real patient data"
        actions={
          canWrite && (
            <>
              <button type="button" className="btn-secondary" onClick={() => setShowGenerate(true)}>
                <Shuffle className="h-4 w-4" /> Generate Cohort
              </button>
              <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4" /> Add Synthetic Patient
              </button>
            </>
          )
        }
      />

      <div className="card">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div>
            <span className="label">Status</span>
            <select className="input w-40" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All statuses</option>
              {['pending', 'waiting', 'allocated', 'discharged'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <span className="label">Fictional priority</span>
            <select className="input w-48" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })}>
              <option value="">All priorities</option>
              {PRIORITY_OPTIONS.map((p) => <option key={p.code} value={p.code}>{p.code}</option>)}
            </select>
          </div>
          <div>
            <span className="label">Care level</span>
            <select className="input w-40" value={filters.careLevel} onChange={(e) => setFilters({ ...filters, careLevel: e.target.value })}>
              <option value="">All care levels</option>
              {CARE_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <button type="button" className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" /> Refresh</button>
          <span className="ml-auto text-xs text-slate-500">{data?.total ?? 0} records</span>
        </div>

        {loading ? <Loading /> : fetchError ? <ErrorState message={fetchError} onRetry={reload} /> : (
          <DataTable
            columns={[
              { key: 'mrn', header: 'MRN', render: (r) => <span className="font-mono text-xs text-slate-600">{r.mrn}</span> },
              { key: 'name', header: 'Synthetic Name', render: (r) => <span className="font-medium text-navy-800">{r.name}</span> },
              { key: 'priority', header: 'Fictional Priority', render: (r) => <Badge color={priorityColor(r.priority)}>{r.priority}</Badge> },
              { key: 'requiredCareLevel', header: 'Care Level', render: (r) => <Badge color={r.requiredCareLevel === 'icu' ? 'red' : 'slate'}>{r.requiredCareLevel}</Badge> },
              { key: 'requiredEquipment', header: 'Equipment', render: (r) => r.requiredEquipment?.length ? r.requiredEquipment.join(', ') : '—' },
              { key: 'arrivalMinute', header: 'Arrival (min)', render: (r) => r.arrivalMinute },
              { key: 'estimatedStayMinutes', header: 'Stay (min)', render: (r) => r.estimatedStayMinutes },
              { key: 'allocationStatus', header: 'Status', render: (r) => <Badge color={statusColor(r.allocationStatus)}>{r.allocationStatus}</Badge> },
              ...(canWrite ? [{
                key: 'actions', header: 'Actions', render: (r) => (
                  <button type="button" onClick={() => onDelete(r)} disabled={r.allocationStatus === 'allocated'} className="text-red-600 hover:text-red-800 disabled:opacity-30" aria-label={`Delete ${r.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                ),
              }] : []),
            ]}
            rows={data?.items ?? []}
            emptyTitle="No synthetic patients found"
            emptyDescription="Generate a reproducible synthetic cohort or add a patient manually."
          />
        )}
      </div>

      <Modal open={showCreate} title="Add Synthetic Patient" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleSubmit(onCreate)} className="space-y-3">
          <Field label="Synthetic name" error={errors.name?.message}>
            <input className="input" {...register('name')} placeholder="e.g. Synthetic Case A" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fictional priority">
              <select className="input" {...register('priority')}>
                {PRIORITY_OPTIONS.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Required care level">
              <select className="input" {...register('requiredCareLevel')}>
                {CARE_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Arrival minute" error={errors.arrivalMinute?.message}>
              <input type="number" className="input" {...register('arrivalMinute')} />
            </Field>
            <Field label="Estimated stay (minutes)" error={errors.estimatedStayMinutes?.message}>
              <input type="number" className="input" {...register('estimatedStayMinutes')} />
            </Field>
          </div>
          <Field label="Required equipment">
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-3">
              {EQUIPMENT_TYPES.map((type) => (
                <label key={type} className="flex items-center gap-2 text-sm capitalize">
                  <input
                    type="checkbox"
                    value={type}
                    checked={equip.includes(type)}
                    onChange={(e) => {
                      const next = e.target.checked ? [...equip, type] : equip.filter((x) => x !== type);
                      setValue('requiredEquipment', next, { shouldValidate: true });
                    }}
                  />
                  {type.replaceAll('_', ' ')}
                </label>
              ))}
            </div>
          </Field>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" {...register('requiresDoctor')} /> Requires doctor</label>
            <label className="flex items-center gap-2"><input type="checkbox" {...register('requiresNurse')} /> Requires nurse</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Create Patient'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={showGenerate} title="Generate Reproducible Synthetic Cohort" onClose={() => setShowGenerate(false)}>
        <form onSubmit={genForm.handleSubmit(onGenerate)} className="space-y-3">
          <p className="text-xs text-slate-500">Same scenario + seed always produces the same fictional cases. No real patient data is used.</p>
          <Field label="Scenario">
            <select className="input" {...genForm.register('scenarioKey')}>
              {SCENARIO_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Number of cases">
              <input type="number" min="1" max="200" className="input" {...genForm.register('count')} />
            </Field>
            <Field label="Random seed">
              <input type="number" min="0" className="input" {...genForm.register('seed')} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowGenerate(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-accent">{busy ? 'Generating…' : 'Generate'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
