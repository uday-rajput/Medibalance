import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Database, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BED_TYPES, CARE_LEVELS, EQUIPMENT_TYPES, STAFF_ROLES } from '../constants.js';
import { AvailabilityPieChart } from '../components/Charts.jsx';
import { Badge, Card, DataTable, ErrorState, Field, Loading, Modal, PageHeader, StatCard, Tabs, statusColor } from '../components/UI.jsx';

const resourceSchema = z.object({
  kind: z.enum(['bed', 'staff', 'equipment']),
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  zone: z.string().trim().min(1).max(60),
  status: z.enum(['available', 'maintenance']),
  bedType: z.string().optional(),
  role: z.string().optional(),
  specialties: z.array(z.string()).optional(),
  capacitySlots: z.coerce.number().int().min(1).max(10).optional(),
  equipmentType: z.string().optional(),
  compatibleCareLevels: z.array(z.string()).optional(),
});

const defaultResource = {
  kind: 'bed', code: '', name: '', zone: 'Ward A', status: 'available',
  bedType: 'general', role: 'doctor', specialties: ['general'], capacitySlots: 1,
  equipmentType: 'monitor', compatibleCareLevels: ['general', 'icu'],
};

export default function ResourcesPage() {
  const { canWrite } = useAuth();
  const { success, error } = useToast();
  const [tab, setTab] = useState('beds');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, loading, error: fetchError, reload } = useFetch(() => Promise.all([api.resources(), api.resourceAvailability()]), []);
  const resources = data?.[0]?.items ?? [];
  const summary = data?.[1]?.summary;

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(resourceSchema),
    defaultValues: defaultResource,
  });
  const kind = watch('kind');
  const specialties = watch('specialties') || [];
  const careLevels = watch('compatibleCareLevels') || [];

  const openCreate = (presetKind) => {
    reset({ ...defaultResource, kind: presetKind });
    setShowCreate(true);
  };

  const onCreate = async (values) => {
    const payload = { ...values };
    if (payload.kind === 'bed') {
      delete payload.role; delete payload.specialties; delete payload.capacitySlots;
      delete payload.equipmentType; delete payload.compatibleCareLevels;
    } else if (payload.kind === 'staff') {
      delete payload.bedType; delete payload.equipmentType; delete payload.compatibleCareLevels;
    } else {
      delete payload.bedType; delete payload.role; delete payload.specialties; delete payload.capacitySlots;
    }
    setBusy(true);
    try {
      await api.createResource(payload);
      success('Resource created.');
      setShowCreate(false);
      reload();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (item) => {
    const next = item.status === 'maintenance' ? 'available' : 'maintenance';
    try {
      await api.updateResource(item._id, { status: next });
      success(`${item.code} set to ${next}.`);
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  const onDelete = async (item) => {
    if (!window.confirm(`Delete resource ${item.code}?`)) return;
    try {
      await api.deleteResource(item._id);
      success('Resource deleted.');
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  const seed = async () => {
    try {
      const res = await api.seedResources();
      success(`Inventory seeded (${res.seeded} resources, ${res.total} total).`);
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  if (loading) return <Loading label="Loading resources…" />;
  if (fetchError) return <ErrorState message={fetchError} onRetry={reload} />;

  const filtered = resources.filter((r) =>
    tab === 'beds' ? r.kind === 'bed'
      : tab === 'staff' ? r.kind === 'staff'
        : tab === 'equipment' ? r.kind === 'equipment' : true,
  );

  const commonColumns = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold text-navy-800">{r.code}</span> },
    { key: 'name', header: 'Name', render: (r) => r.name },
    { key: 'zone', header: 'Zone' },
    { key: 'status', header: 'Status', render: (r) => <Badge color={statusColor(r.status)}>{r.assignedCount > 0 ? `assigned ${r.assignedCount}/${r.capacitySlots}` : r.status}</Badge> },
  ];

  const columns = tab === 'beds'
    ? [...commonColumns, { key: 'bedType', header: 'Bed Type', render: (r) => <Badge color={r.bedType === 'icu' ? 'red' : 'slate'}>{r.bedType}</Badge> }]
    : tab === 'staff'
      ? [...commonColumns,
        { key: 'role', header: 'Role', render: (r) => <Badge color="navy">{r.role}</Badge> },
        { key: 'specialties', header: 'Specialties', render: (r) => r.specialties?.join(', ') },
        { key: 'capacitySlots', header: 'Slots', render: (r) => `${r.assignedCount} / ${r.capacitySlots}` }]
      : [...commonColumns,
        { key: 'equipmentType', header: 'Equipment', render: (r) => r.equipmentType },
        { key: 'compatibleCareLevels', header: 'Care Levels', render: (r) => r.compatibleCareLevels?.join(', ') }];

  return (
    <>
      <PageHeader
        title="Resources & Compatibility"
        subtitle="Beds, ICU, doctors, nurses and equipment · atomic reservation protects every slot"
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={seed}><Database className="h-4 w-4" /> Seed Inventory</button>
            <button type="button" className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" /> Refresh</button>
            {canWrite && <button type="button" className="btn-primary" onClick={() => openCreate(tab === 'beds' ? 'bed' : tab === 'staff' ? 'staff' : 'equipment')}><Plus className="h-4 w-4" /> Add Resource</button>}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Beds Available" value={`${summary.beds.available} / ${summary.beds.total}`} sublabel={`ICU: ${summary.beds.icu} total`} />
        <StatCard label="Staff On Duty" value={`${summary.staff.available} / ${summary.staff.total}`} sublabel={`${summary.staff.doctors} doctors · ${summary.staff.nurses} nurses`} tone="teal" />
        <StatCard label="Staff Slots Free" value={`${summary.staff.totalSlots - summary.staff.assignedSlots} / ${summary.staff.totalSlots}`} sublabel="Concurrent assignment capacity" />
        <StatCard label="Equipment Available" value={`${summary.equipment.available} / ${summary.equipment.total}`} sublabel={`${Object.keys(summary.equipment.byType).length} equipment types`} tone="teal" />
      </div>

      <div className="card">
        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'beds', label: `Beds & ICU (${summary.beds.total})` },
            { key: 'staff', label: `Doctors & Nurses (${summary.staff.total})` },
            { key: 'equipment', label: `Equipment (${summary.equipment.total})` },
            { key: 'availability', label: 'Availability Overview' },
          ]}
        />

        {tab === 'availability' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="Available Resource Mix" subtitle="Currently free demonstration resources">
              <AvailabilityPieChart summary={summary} />
            </Card>
            <Card title="Equipment by Type" subtitle="Availability and maintenance state">
              <DataTable
                columns={[
                  { key: 'type', header: 'Type', render: (r) => <span className="capitalize">{r.type.replaceAll('_', ' ')}</span> },
                  { key: 'total', header: 'Total' },
                  { key: 'available', header: 'Available' },
                  { key: 'maintenance', header: 'Maintenance' },
                ]}
                rows={Object.entries(summary.equipment.byType).map(([type, v]) => ({ type, ...v }))}
              />
            </Card>
          </div>
        ) : (
          <DataTable
            columns={[
              ...columns,
              ...(canWrite ? [{
                key: 'actions', header: 'Actions', render: (r) => (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => toggleStatus(r)} disabled={r.status === 'occupied'} className="text-xs font-medium text-teal-700 hover:underline disabled:opacity-40">
                      {r.status === 'maintenance' ? 'Restore' : 'Maintenance'}
                    </button>
                    <button type="button" onClick={() => onDelete(r)} disabled={r.status === 'occupied' || r.assignedCount > 0} className="text-red-600 hover:text-red-800 disabled:opacity-30" aria-label={`Delete ${r.code}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              }] : []),
            ]}
            rows={filtered}
            emptyTitle="No resources in this category"
            emptyDescription="Use Seed Inventory to populate the demonstration hospital or add a resource manually."
          />
        )}
      </div>

      <Modal open={showCreate} title="Add Resource" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleSubmit(onCreate)} className="space-y-3">
          <Field label="Resource kind">
            <select className="input" {...register('kind')}>
              <option value="bed">Bed / ICU Bed</option>
              <option value="staff">Doctor / Nurse</option>
              <option value="equipment">Equipment</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Code" error={errors.code?.message}><input className="input" {...register('code')} placeholder="e.g. BED-G99" /></Field>
            <Field label="Name" error={errors.name?.message}><input className="input" {...register('name')} placeholder="e.g. General Bed 99" /></Field>
            <Field label="Zone"><input className="input" {...register('zone')} /></Field>
            <Field label="Status">
              <select className="input" {...register('status')}><option value="available">available</option><option value="maintenance">maintenance</option></select>
            </Field>
          </div>

          {kind === 'bed' && (
            <Field label="Bed type"><select className="input" {...register('bedType')}>{BED_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}</select></Field>
          )}
          {kind === 'staff' && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Role"><select className="input" {...register('role')}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
                <Field label="Capacity slots"><input type="number" min="1" max="10" className="input" {...register('capacitySlots')} /></Field>
              </div>
              <Field label="Specialties">
                <div className="flex gap-4">
                  {CARE_LEVELS.map((level) => (
                    <label key={level} className="flex items-center gap-2 text-sm capitalize">
                      <input type="checkbox" checked={specialties.includes(level)} onChange={(e) => setValue('specialties', e.target.checked ? [...specialties, level] : specialties.filter((x) => x !== level))} />
                      {level}
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          )}
          {kind === 'equipment' && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3">
              <Field label="Equipment type">
                <select className="input" {...register('equipmentType')}>{EQUIPMENT_TYPES.map((e) => <option key={e} value={e}>{e.replaceAll('_', ' ')}</option>)}</select>
              </Field>
              <Field label="Compatible care levels">
                <div className="flex gap-4">
                  {CARE_LEVELS.map((level) => (
                    <label key={level} className="flex items-center gap-2 text-sm capitalize">
                      <input type="checkbox" checked={careLevels.includes(level)} onChange={(e) => setValue('compatibleCareLevels', e.target.checked ? [...careLevels, level] : careLevels.filter((x) => x !== level))} />
                      {level}
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Create Resource'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
