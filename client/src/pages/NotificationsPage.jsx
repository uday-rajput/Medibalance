import React from 'react';
import { Bell, CheckCheck, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../context/ToastContext.jsx';
import { Badge, Card, ErrorState, Loading, PageHeader, statusColor } from '../components/UI.jsx';

export default function NotificationsPage() {
  const { success, error } = useToast();
  const { data, loading, error: fetchError, reload } = useFetch(() => api.notifications({ limit: 100 }), []);

  const markRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  const markAll = async () => {
    try {
      await api.markAllNotificationsRead();
      success('All notifications marked as read.');
      reload();
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications & Bottleneck Alerts"
        subtitle="Application-level capacity warnings and simulation completion notices"
        actions={data?.unreadCount ? (
          <button type="button" className="btn-secondary" onClick={markAll}><CheckCheck className="h-4 w-4" /> Mark all read ({data.unreadCount})</button>
        ) : null}
      />
      <Card title={`Notifications (${data?.total ?? 0})`} subtitle="Advisory alerts derived from deterministic simulation metrics">
        {loading ? <Loading /> : fetchError ? <ErrorState message={fetchError} onRetry={reload} /> : !data?.items?.length ? (
          <p className="py-8 text-center text-sm text-slate-500">No notifications yet. Run a surge simulation to generate advisory bottleneck alerts.</p>
        ) : (
          <ul className="space-y-3">
            {data.items.map((item) => (
              <li key={item._id} className={`rounded-lg border p-4 ${item.isRead ? 'border-slate-200 bg-white' : 'border-teal-200 bg-teal-50/30'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-teal-700" />
                    <span className="font-semibold text-navy-800">{item.title}</span>
                    <Badge color={statusColor(item.severity)}>{item.severity}</Badge>
                    {!item.isRead && <Badge color="teal">unread</Badge>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</span>
                    {!item.isRead && (
                      <button type="button" onClick={() => markRead(item._id)} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark read
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm text-slate-700">{item.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
