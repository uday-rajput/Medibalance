import React, { useState } from 'react';
import { Play, RefreshCw, Trash2, Undo2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatReason } from '../constants.js';
import { Badge, Card, DataTable, ErrorState, Field, Loading, PageHeader, StatCard, priorityColor } from '../components/UI.jsx';

export default function AllocationCenterPage() {
  const { canWrite } = useAuth();
  const { success, error } = useToast();
  const [patientId, setPatientId] = useState('');
  const [strategy, setStrategy] = useState('smart');
  const [busy, setBusy] = useState(false);
  const { data, loading, error: fetchError, reload } = useFetch(
    () => Promise.all([api.patients(), api.allocations({ status: 'active' }), api.waitlist()]),
    [],
  );
  const patients = data?.[0]?.items ?? [];
  const allocations = data?.[1]?.items ?? [];
  const waitlist = data?.[2]?.items ?? [];
  const patientById = Object.fromEntries(patients.map((p) => [p._id, p]));
  const eligible = patients.filter((p) => p.allocationStatus === 'pending' || p.allocationStatus === 'waiting');

  const allocate = async (e) => {
    e.preventDefault();
    if (!patientId) return;
    setBusy(true);
    try {
      const result = await api.allocate({ patientId, strategy });
      if (result.allocated) {
        success(`Advisory ${strategy.toUpperCase()} reservation created for ${patientById[patientId]?.name}.`);
      } else {
        success(`No compatible bundle available; patient added to waiting list (${result.reasonCodes.join(', ')}).`);
      }
      setPatientId('');
      reload();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const release = async (id) => {
    try {
      const res = await api.release(id);
      success(res.promotion?.allocatedCount ? 'Allocation released and waiting-list patient promoted.' : 'Allocation released.');
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  const sweep = async () => {
    try {
      const res = await api.sweepWaitlist();
      success(`Waiting-list sweep complete: ${res.allocatedCount} advisory allocation(s).`);
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  const removeEntry = async (id) => {
    try {
      await api.removeWaitlist(id);
      success('Removed from waiting list.');
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  if (loading) return <Loading label="Loading allocation center…" />;
  if (fetchError) return <ErrorState message={fetchError} onRetry={reload} />;

  return (
    <>
      <PageHeader
        title="Allocation Center"
        subtitle="Atomic advisory resource reservations · Fixed FIFO or Smart fictional-priority strategy"
        actions={<button type="button" className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" /> Refresh</button>}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Active Allocations" value={allocations.length} sublabel="Atomic claims on live inventory" tone="teal" />
        <StatCard label="Waiting List" value={waitlist.length} sublabel="Structured blocking reason codes" tone="amber" />
        <StatCard label="Eligible Synthetic Patients" value={eligible.length} sublabel="Pending or waiting" />
      </div>

      {canWrite && (
        <Card title="Reserve Resources (Advisory)" subtitle="Uses conditional atomic claims so no bed, staff slot or equipment unit is double-assigned">
          <form onSubmit={allocate} className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
            <Field label="Synthetic patient">
              <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
                <option value="">Select a pending patient…</option>
                {eligible.map((p) => <option key={p._id} value={p._id}>{p.name} · {p.priority} · {p.requiredCareLevel}</option>)}
              </select>
            </Field>
            <Field label="Strategy">
              <select className="input" value={strategy} onChange={(e) => setStrategy(e.target.value)}>
                <option value="smart">Smart (fictional priority + best-fit)</option>
                <option value="fixed">Fixed (FIFO + first-fit)</option>
              </select>
            </Field>
            <button type="submit" disabled={busy || !patientId} className="btn-accent"><Play className="h-4 w-4" /> {busy ? 'Reserving…' : 'Allocate'}</button>
          </form>
        </Card>
      )}

      <Card title="Active Advisory Allocations" subtitle="Release to free resources and automatically promote the next compatible waiting patient">
        <DataTable
          columns={[
            { key: 'patient', header: 'Patient', render: (r) => patientById[r.patientId]?.name ?? r.patientId },
            { key: 'priority', header: 'Fictional Priority', render: (r) => <Badge color={priorityColor(patientById[r.patientId]?.priority)}>{patientById[r.patientId]?.priority ?? '—'}</Badge> },
            { key: 'strategy', header: 'Strategy', render: (r) => <Badge color="navy">{r.strategy}</Badge> },
            { key: 'allocatedAtMinute', header: 'Allocated (min)' },
            { key: 'expectedReleaseMinute', header: 'Expected Release (min)' },
            { key: 'status', header: 'Status', render: () => <Badge color="green">active · advisory</Badge> },
            ...(canWrite ? [{
              key: 'actions', header: 'Action', render: (r) => (
                <button type="button" onClick={() => release(r._id)} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
                  <Undo2 className="h-3.5 w-3.5" /> Release
                </button>
              ),
            }] : []),
          ]}
          rows={allocations}
          emptyTitle="No active allocations"
          emptyDescription="Reserve an eligible synthetic patient above to see atomic resource claims."
        />
      </Card>

      <Card
        title="Waiting List"
        subtitle="Ordered by fictional priority rank, arrival minute, then deterministic id"
        actions={canWrite && waitlist.length > 0 ? (
          <button type="button" onClick={sweep} className="btn-secondary"><Play className="h-4 w-4" /> Sweep Waiting List</button>
        ) : null}
      >
        <DataTable
          columns={[
            { key: 'patient', header: 'Patient', render: (r) => patientById[r.patientId]?.name ?? r.patientId },
            { key: 'priority', header: 'Fictional Priority', render: (r) => <Badge color={priorityColor(r.priority)}>{r.priority}</Badge> },
            { key: 'requiredCareLevel', header: 'Care Level', render: (r) => <Badge color={r.requiredCareLevel === 'icu' ? 'red' : 'slate'}>{r.requiredCareLevel}</Badge> },
            { key: 'reasonCodes', header: 'Reason Codes', render: (r) => (
              <div className="flex flex-wrap gap-1">{(r.reasonCodes ?? []).map((code) => <Badge key={code} color="amber">{formatReason(code)}</Badge>)}</div>
            ) },
            { key: 'enqueuedAtMinute', header: 'Arrival (min)' },
            ...(canWrite ? [{
              key: 'actions', header: 'Action', render: (r) => (
                <button type="button" onClick={() => removeEntry(r._id)} className="text-red-600 hover:text-red-800" aria-label="Remove waiting entry"><Trash2 className="h-4 w-4" /></button>
              ),
            }] : []),
          ]}
          rows={waitlist}
          emptyTitle="Waiting list is empty"
          emptyDescription="Patients appear here when no compatible resource bundle is currently free."
        />
      </Card>
    </>
  );
}
