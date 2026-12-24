import React from 'react';
import { Download, FileCode2, FileSpreadsheet, FileText } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../context/ToastContext.jsx';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { Badge, Card, DataTable, ErrorState, Loading, PageHeader } from '../components/UI.jsx';

export default function ReportsPage() {
  const { success, error } = useToast();
  const { data, loading, error: fetchError, reload } = useFetch(() => api.reportableSimulations(), []);

  const download = async (path, fallbackName) => {
    try {
      const result = await api.downloadReport(path, fallbackName);
      success(`Downloaded ${result.filename}.`);
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <>
      <PageHeader title="Reports & Export" subtitle="Download advisory Fixed vs Smart simulation results in CSV, HTML or JSON" />
      <AdvisoryBanner />

      <Card title="Summary Report" subtitle="All recorded simulations with Fixed vs Smart averages">
        <div className="flex flex-wrap gap-2">
          {[
            { format: 'csv', label: 'CSV', icon: FileSpreadsheet },
            // { format: 'html', label: 'HTML', icon: FileText },
            // { format: 'json', label: 'JSON', icon: FileCode2 },
          ].map(({ format, label, icon: Icon }) => (
            <button key={format} type="button" onClick={() => download(`/reports/summary?format=${format}`, `medibalance-summary.${format}`)} className="btn-secondary">
              <Icon className="h-4 w-4" /> <Download className="h-3.5 w-3.5" /> {label} Summary
            </button>
          ))}
        </div>
      </Card>

      <Card title="Per-Simulation Reports" subtitle="Includes summary metrics, bottleneck alerts, and per-patient outcomes">
        {loading ? <Loading /> : fetchError ? <ErrorState message={fetchError} onRetry={reload} /> : (
          <DataTable
            columns={[
              { key: 'name', header: 'Simulation', render: (r) => <span className="font-medium text-navy-800">{r.name}</span> },
              { key: 'scenarioKey', header: 'Scenario', render: (r) => <Badge color="navy">{r.scenarioKey.replaceAll('_', ' ')}</Badge> },
              { key: 'seed', header: 'Seed' },
              { key: 'createdAt', header: 'Created', render: (r) => new Date(r.createdAt).toLocaleString() },
              { key: 'exports', header: 'Export', render: (r) => (
                <div className="flex gap-1.5">
                  {/* {['csv', 'html', 'json'].map((format) => ( */}
                  {['csv'].map((format) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => download(`/reports/simulation/${r._id}?format=${format}`, `medibalance-${r._id}.${format}`)}
                      className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-teal-700 hover:border-teal-400 hover:bg-teal-50"
                    >
                      {format.toUpperCase()}
                    </button>
                  ))}
                </div>
              ) },
            ]}
            rows={data?.items ?? []}
            emptyTitle="No reports available yet"
            emptyDescription="Run a surge simulation first; reports are generated from saved simulation snapshots."
          />
        )}
      </Card>
    </>
  );
}
