import { useState, useEffect, useCallback } from 'react';
import axiosClient from '../api/axiosClient';
import AppShell from '../components/layout/AppShell';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [eventFilter, setEventFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 30 };
      if (eventFilter) params.event = eventFilter;
      const res = await axiosClient.get('/admin/audit-logs', { params });
      setLogs(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [eventFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Security Audit Logs</h1>
          <p className="text-sm text-slate-400">
            Append-only authentication and role-change trail for your workspace.
          </p>
        </div>

        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
        >
          <option value="">All Events</option>
          <option value="login">login</option>
          <option value="failed_login">failed_login</option>
          <option value="logout">logout</option>
          <option value="role_change">role_change</option>
          <option value="member_added">member_added</option>
          <option value="member_status_change">member_status_change</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-sm text-slate-400">
          Loading audit logs...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 uppercase text-slate-400">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {logs.map((entry) => (
                <tr key={entry._id} className="text-slate-300">
                  <td className="py-3 px-4 font-mono">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-semibold text-white">{entry.event}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`rounded px-2 py-0.5 ${
                        entry.outcome === 'success'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {entry.outcome}
                    </span>
                  </td>
                  <td className="py-3 px-4">{entry.userId?.email || 'anonymous'}</td>
                  <td className="py-3 px-4 font-mono text-slate-400">{entry.ip || '\u2014'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}