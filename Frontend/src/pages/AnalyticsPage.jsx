import { useState, useEffect, useCallback } from 'react';
import axiosClient from '../api/axiosClient';
import AppShell from '../components/layout/AppShell';

export default function AnalyticsPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/assignments/stats');
      setStats(res.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Workspace Analytics</h1>
        <p className="text-sm text-slate-400">
          Assignment counts by status, priority, and overdue workload for your active workspace.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-sm text-slate-400">
          Calculating workspace metrics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-xs text-slate-400">Total Assignments</div>
              <div className="mt-1 text-2xl font-bold text-white">{stats?.total ?? 0}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-xs text-slate-400">To Do</div>
              <div className="mt-1 text-2xl font-bold text-slate-200">
                {stats?.byStatus?.todo ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-xs text-slate-400">In Progress</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {stats?.byStatus?.in_progress ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-xs text-slate-400">Overdue</div>
              <div className="mt-1 text-2xl font-bold text-rose-400">{stats?.overdue ?? 0}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-sm font-semibold text-white mb-3">Completion & Status</h2>
              <div className="space-y-2 text-sm text-slate-300">
                <div className="flex justify-between">
                  <span>Completed (Done)</span>
                  <span className="font-semibold text-emerald-300">
                    {stats?.byStatus?.done ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>In Progress</span>
                  <span className="font-semibold text-amber-300">
                    {stats?.byStatus?.in_progress ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>To Do</span>
                  <span className="font-semibold">{stats?.byStatus?.todo ?? 0}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-sm font-semibold text-white mb-3">Priority Breakdown</h2>
              <div className="space-y-2 text-sm text-slate-300">
                <div className="flex justify-between">
                  <span>High Priority</span>
                  <span className="font-semibold text-rose-400">
                    {stats?.byPriority?.high ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Medium Priority</span>
                  <span className="font-semibold text-amber-300">
                    {stats?.byPriority?.medium ?? 0}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Low Priority</span>
                  <span className="font-semibold text-slate-400">
                    {stats?.byPriority?.low ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}