import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { Badge, Card, DataTable, ErrorState, Field, Loading, PageHeader, Tabs } from '../components/UI.jsx';

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40),
  timezone: z.string().trim().min(2).max(60),
  settings: z.object({
    defaultHorizonMinutes: z.coerce.number().int().min(15).max(1440),
    surgeAlertThresholdPct: z.coerce.number().min(1).max(100),
    icuOccupancyAlertPct: z.coerce.number().min(1).max(100),
    unmetDemandAlertPct: z.coerce.number().min(1).max(100),
    autoPromoteWaitlist: z.boolean(),
    advisoryDisclaimer: z.string().min(10).max(400),
  }),
});

const userSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'analyst', 'viewer']),
});

export default function SettingsPage() {
  const { isAdmin, user: currentUser } = useAuth();
  const { success, error } = useToast();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') || 'hospital');
  const [busy, setBusy] = useState(false);
  const [categories, setCategories] = useState([]);
  const [showCreateUser, setShowCreateUser] = useState(false);

  const { data: settings, loading: settingsLoading, error: settingsError, reload: reloadSettings } = useFetch(() => api.settings(), []);
  const { data: policy, loading: policyLoading, reload: reloadPolicy } = useFetch(() => api.priority(), []);
  const { data: users, loading: usersLoading, reload: reloadUsers } = useFetch(() => isAdmin ? api.users() : Promise.resolve({ items: [] }), [isAdmin]);

  const settingsForm = useForm({ resolver: zodResolver(settingsSchema) });
  const userForm = useForm({ resolver: zodResolver(userSchema), defaultValues: { role: 'analyst' } });

  useEffect(() => {
    const t = params.get('tab');
    if (t && ['hospital', 'priority', 'users'].includes(t)) setTab(t);
  }, [params]);

  useEffect(() => {
    if (settings) settingsForm.reset(settings);
  }, [settings]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (policy?.active?.categories) setCategories(policy.active.categories.map((c) => ({ ...c })));
  }, [policy]);

  const changeTab = (next) => {
    setTab(next);
    setParams(next === 'hospital' ? {} : { tab: next }, { replace: true });
  };

  const saveSettings = async (values) => {
    setBusy(true);
    try {
      await api.updateSettings(values);
      success('Hospital settings saved.');
      reloadSettings();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePriority = async () => {
    if (!policy?.active?._id) return;
    setBusy(true);
    try {
      const created = await api.updatePriority(policy.active._id, categories);
      success(`Fictional priority policy version ${created.version} activated.`);
      reloadPolicy();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createUser = async (values) => {
    setBusy(true);
    try {
      await api.createUser(values);
      success('User created.');
      setShowCreateUser(false);
      userForm.reset({ role: 'analyst' });
      reloadUsers();
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const updateUser = async (id, patch) => {
    try {
      await api.updateUser(id, patch);
      success('User updated.');
      reloadUsers();
    } catch (err) {
      error(err.message);
    }
  };

  const deleteUser = async (item) => {
    if (!window.confirm(`Delete user ${item.email}?`)) return;
    try {
      await api.deleteUser(item._id);
      success('User deleted.');
      reloadUsers();
    } catch (err) {
      error(err.message);
    }
  };

  const tabs = [
    { key: 'hospital', label: 'Hospital Settings' },
    { key: 'priority', label: 'Fictional Priority Policy' },
    ...(isAdmin ? [{ key: 'users', label: 'Users & Permissions' }] : []),
  ];

  return (
    <>
      <PageHeader title="Settings & Administration" subtitle="Hospital configuration, fictional priority weights and role-based access" />
      <AdvisoryBanner />
      <Tabs active={tab} onChange={changeTab} tabs={tabs} />

      {tab === 'hospital' && (
        settingsLoading ? <Loading /> : settingsError ? <ErrorState message={settingsError} onRetry={reloadSettings} /> : (
          <Card title="Hospital Configuration" subtitle="Alert thresholds and simulation defaults">
            <form onSubmit={settingsForm.handleSubmit(saveSettings)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Hospital name" error={settingsForm.formState.errors.name?.message}>
                  <input className="input" {...settingsForm.register('name')} disabled={!isAdmin} />
                </Field>
                <Field label="Hospital code" error={settingsForm.formState.errors.code?.message}>
                  <input className="input" {...settingsForm.register('code')} disabled={!isAdmin} />
                </Field>
                <Field label="Timezone">
                  <input className="input" {...settingsForm.register('timezone')} disabled={!isAdmin} />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Default horizon (min)"><input type="number" className="input" {...settingsForm.register('settings.defaultHorizonMinutes')} disabled={!isAdmin} /></Field>
                <Field label="Surge alert threshold (%)"><input type="number" className="input" {...settingsForm.register('settings.surgeAlertThresholdPct')} disabled={!isAdmin} /></Field>
                <Field label="ICU occupancy alert (%)"><input type="number" className="input" {...settingsForm.register('settings.icuOccupancyAlertPct')} disabled={!isAdmin} /></Field>
                <Field label="Unmet demand alert (%)"><input type="number" className="input" {...settingsForm.register('settings.unmetDemandAlertPct')} disabled={!isAdmin} /></Field>
              </div>
              <Field label="Advisory disclaimer">
                <textarea rows={2} className="input" {...settingsForm.register('settings.advisoryDisclaimer')} disabled={!isAdmin} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...settingsForm.register('settings.autoPromoteWaitlist')} disabled={!isAdmin} /> Auto-promote waiting list on allocation release
              </label>
              {isAdmin && <button type="submit" disabled={busy} className="btn-primary"><Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save Settings'}</button>}
            </form>
          </Card>
        )
      )}

      {tab === 'priority' && (
        policyLoading ? <Loading /> : (
          <div className="space-y-5">
            <Card title={`Fictional Priority Policy — Version ${policy?.active?.version ?? 1}`} subtitle="Predefined fictional categories used by Smart allocation · not medically validated triage" actions={<Badge color="amber">Fictional</Badge>}>
              <div className="space-y-3">
                {categories.map((cat, idx) => (
                  <div key={cat.code} className="grid grid-cols-1 items-end gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-6">
                    <Field label="Code"><input className="input" value={cat.code} disabled /></Field>
                    <Field label="Label"><input className="input" value={cat.label} disabled={!isAdmin} onChange={(e) => setCategories(categories.map((c, i) => i === idx ? { ...c, label: e.target.value } : c))} /></Field>
                    <Field label="Rank"><input type="number" min="1" max="20" className="input" value={cat.rank} disabled={!isAdmin} onChange={(e) => setCategories(categories.map((c, i) => i === idx ? { ...c, rank: Number(e.target.value) } : c))} /></Field>
                    <Field label="Weight"><input type="number" min="1" max="1000" className="input" value={cat.weight} disabled={!isAdmin} onChange={(e) => setCategories(categories.map((c, i) => i === idx ? { ...c, weight: Number(e.target.value) } : c))} /></Field>
                    <Field label="Color"><input type="color" className="h-9 w-full rounded border border-slate-300 p-1" value={cat.color} disabled={!isAdmin} onChange={(e) => setCategories(categories.map((c, i) => i === idx ? { ...c, color: e.target.value } : c))} /></Field>
                    <p className="text-xs text-slate-500">{cat.description}</p>
                  </div>
                ))}
              </div>
              {isAdmin && (
                <div className="mt-4 flex items-center gap-3">
                  <button type="button" onClick={savePriority} disabled={busy} className="btn-primary"><Save className="h-4 w-4" /> Save as New Version</button>
                  <button type="button" onClick={reloadPolicy} className="btn-secondary"><RefreshCw className="h-4 w-4" /> Reset</button>
                </div>
              )}
            </Card>
            <Card title="Policy Version History" subtitle="Activation restores a previous fictional priority configuration">
              <DataTable
                columns={[
                  { key: 'version', header: 'Version' },
                  { key: 'name', header: 'Name' },
                  { key: 'isActive', header: 'Status', render: (r) => <Badge color={r.isActive ? 'teal' : 'slate'}>{r.isActive ? 'active' : 'archived'}</Badge> },
                  { key: 'createdAt', header: 'Created', render: (r) => new Date(r.createdAt).toLocaleString() },
                  ...(isAdmin ? [{
                    key: 'actions', header: 'Action', render: (r) => !r.isActive ? (
                      <button type="button" onClick={async () => { try { await api.activatePriority(r._id); success('Policy version activated.'); reloadPolicy(); } catch (e) { error(e.message); } }} className="text-xs font-medium text-teal-700 hover:underline">Activate</button>
                    ) : '—',
                  }] : []),
                ]}
                rows={policy?.history ?? []}
              />
            </Card>
          </div>
        )
      )}

      {tab === 'users' && isAdmin && (
        <Card
          title="Users & Permissions"
          subtitle="Admin: full control · Analyst: simulations & allocations · Viewer: read-only"
          actions={<button type="button" onClick={() => setShowCreateUser(true)} className="btn-primary"><Plus className="h-4 w-4" /> Add User</button>}
        >
          {usersLoading ? <Loading /> : (
            <DataTable
              columns={[
                { key: 'name', header: 'Name' },
                { key: 'email', header: 'Email' },
                { key: 'role', header: 'Role', render: (r) => <Badge color={r.role === 'admin' ? 'navy' : r.role === 'analyst' ? 'teal' : 'slate'}>{r.role}</Badge> },
                { key: 'isActive', header: 'Status', render: (r) => <Badge color={r.isActive ? 'green' : 'red'}>{r.isActive ? 'active' : 'disabled'}</Badge> },
                { key: 'lastLoginAt', header: 'Last Login', render: (r) => r.lastLoginAt ? new Date(r.lastLoginAt).toLocaleString() : '—' },
                { key: 'actions', header: 'Actions', render: (r) => (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Role for ${r.email}`}
                      className="rounded border border-slate-200 px-2 py-1 text-xs"
                      value={r.role}
                      onChange={(e) => updateUser(r._id, { role: e.target.value })}
                    >
                      {['admin', 'analyst', 'viewer'].map((role) => <option key={role} value={role}>{role}</option>)}
                    </select>
                    <button type="button" onClick={() => updateUser(r._id, { isActive: !r.isActive })} className="text-xs font-medium text-teal-700 hover:underline">
                      {r.isActive ? 'Disable' : 'Enable'}
                    </button>
                    {String(r._id) !== String(currentUser?._id ?? currentUser?.id) && (
                      <button type="button" onClick={() => deleteUser(r)} aria-label={`Delete ${r.email}`} className="text-red-600 hover:text-red-800"><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                ) },
              ]}
              rows={users?.items ?? []}
            />
          )}
        </Card>
      )}

      {showCreateUser && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-900/50 p-4" role="dialog" aria-modal="true" aria-label="Add User">
          <div className="card w-full max-w-md">
            <h2 className="mb-4 text-lg font-semibold">Add User</h2>
            <form onSubmit={userForm.handleSubmit(createUser)} className="space-y-3">
              <Field label="Name" error={userForm.formState.errors.name?.message}><input className="input" {...userForm.register('name')} /></Field>
              <Field label="Email" error={userForm.formState.errors.email?.message}><input type="email" className="input" {...userForm.register('email')} /></Field>
              <Field label="Password (min 8 chars)" error={userForm.formState.errors.password?.message}><input type="password" className="input" {...userForm.register('password')} /></Field>
              <Field label="Role"><select className="input" {...userForm.register('role')}><option value="admin">admin</option><option value="analyst">analyst</option><option value="viewer">viewer</option></select></Field>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setShowCreateUser(false)}>Cancel</button>
                <button type="submit" disabled={busy} className="btn-primary">Create User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
