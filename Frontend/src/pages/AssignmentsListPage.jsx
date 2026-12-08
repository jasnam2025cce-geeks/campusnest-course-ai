import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Sparkles, Calendar, User } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useWorkspaceSocket } from '../context/SocketContext';
import AppShell from '../components/layout/AppShell';

const STATUS_BADGE = {
  todo: 'bg-slate-800 text-slate-300 border-slate-700',
  in_progress: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  done: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const PRIORITY_BADGE = {
  low: 'text-slate-400',
  medium: 'text-amber-300',
  high: 'text-rose-400 font-semibold',
};

export default function AssignmentsListPage() {
  const { user } = useAuth();
  const { socket } = useWorkspaceSocket();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nowMs] = useState(() => Date.now());

  const currentUserId = user?.id || user?._id || '';

  const fetchAssignments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (status) params.status = status;
      if (priority) params.priority = priority;
      if (onlyMine) params.mine = 'true';
      if (search.trim()) params.search = search.trim();

      const res = await axiosClient.get('/assignments', { params });
      setItems(res.data?.data || []);
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assignments');
    } finally {
      setLoading(false);
    }
  }, [page, status, priority, onlyMine, search]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleCreated = ({ assignment }) => {
      if (!assignment) return;
      if (page !== 1 || status || priority || search.trim()) {
        fetchAssignments();
        return;
      }
      if (onlyMine) {
        const creatorId = assignment.createdBy?._id || assignment.createdBy;
        const assigneeId = assignment.assigneeId?._id || assignment.assigneeId;
        if (String(creatorId) !== String(currentUserId) && String(assigneeId) !== String(currentUserId)) {
          return;
        }
      }
      setItems((prev) => {
        if (prev.some((item) => item._id === assignment._id)) return prev;
        return [assignment, ...prev].slice(0, 10);
      });
      setPagination((prev) => ({ ...prev, total: (prev.total || 0) + 1 }));
    };

    const handleUpdated = ({ assignment }) => {
      if (!assignment) return;
      setItems((prev) =>
        prev.map((item) => (item._id === assignment._id ? { ...item, ...assignment } : item))
      );
    };

    const handleSummarized = ({ assignmentId, aiSummary }) => {
      if (!assignmentId) return;
      setItems((prev) =>
        prev.map((item) => (item._id === assignmentId ? { ...item, aiSummary } : item))
      );
    };

    const handleDeleted = ({ assignmentId }) => {
      if (!assignmentId) return;
      setItems((prev) => prev.filter((item) => item._id !== assignmentId));
      setPagination((prev) => ({ ...prev, total: Math.max(0, (prev.total || 1) - 1) }));
    };

    socket.on('assignment:created', handleCreated);
    socket.on('assignment:updated', handleUpdated);
    socket.on('assignment:summarized', handleSummarized);
    socket.on('assignment:deleted', handleDeleted);

    return () => {
      socket.off('assignment:created', handleCreated);
      socket.off('assignment:updated', handleUpdated);
      socket.off('assignment:summarized', handleSummarized);
      socket.off('assignment:deleted', handleDeleted);
    };
  }, [socket, page, status, priority, onlyMine, search, currentUserId, fetchAssignments]);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Assignments</h1>
          <p className="text-sm text-slate-400">
            Course tasks, attachments, and AI study summaries in your workspace.
          </p>
        </div>
        <Link
          to="/assignments/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition"
        >
          <Plus className="h-4 w-4" />
          New Assignment
        </Link>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => {
                setOnlyMine(false);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                !onlyMine
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              All Workspace
            </button>
            <button
              type="button"
              onClick={() => {
                setOnlyMine(true);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                onlyMine
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              My Assignments
            </button>
          </div>

          <span className="text-xs text-slate-400">
            Showing {items.length} of {pagination.total} assignment{pagination.total === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or notes..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Done</option>
          </select>

          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
          Loading assignments...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-sm text-slate-300">
            {onlyMine
              ? 'You have not created or been assigned any matching assignments yet.'
              : 'No assignments match your current filter.'}
          </p>
          <Link
            to="/assignments/new"
            className="mt-3 inline-block text-xs font-semibold text-amber-300 hover:underline"
          >
            Create your first assignment
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const creatorId = item.createdBy?._id || item.createdBy;
            const isMine = currentUserId && String(creatorId) === String(currentUserId);
            const isOverdue =
              item.dueDate &&
              item.status !== 'done' &&
              new Date(item.dueDate).getTime() < nowMs;

            return (
              <Link
                key={item._id}
                to={`/assignments/${item._id}`}
                className="block rounded-xl border border-slate-800 bg-slate-900/90 p-4 hover:border-amber-400/40 transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white flex flex-wrap items-center gap-2">
                      <span>{item.title}</span>
                      {item.aiSummary?.summary && (
                        <span className="inline-flex items-center gap-1 rounded bg-indigo-950 border border-indigo-500/30 px-2 py-0.5 text-[11px] text-indigo-200">
                          <Sparkles className="h-3 w-3" />
                          AI Ready
                        </span>
                      )}
                    </h2>
                    <p className="mt-1 text-sm text-slate-400 line-clamp-2">{item.description}</p>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className={`uppercase tracking-wider ${PRIORITY_BADGE[item.priority] || ''}`}>
                      {item.priority}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-medium ${
                        STATUS_BADGE[item.status] || STATUS_BADGE.todo
                      }`}
                    >
                      {item.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      Created by <strong className="font-medium text-slate-200">{item.createdBy?.name || 'Member'}</strong>
                      {isMine && (
                        <span className="ml-1.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          You
                        </span>
                      )}
                    </span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      isOverdue ? 'text-rose-300 font-medium' : 'text-slate-400'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {item.dueDate
                      ? `${isOverdue ? 'Overdue' : 'Due'} ${new Date(item.dueDate).toLocaleDateString()}`
                      : 'No due date'}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}