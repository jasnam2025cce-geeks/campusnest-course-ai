import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  PlusCircle,
  BarChart3,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
  GraduationCap,
  Building2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SystemBanner from '../common/SystemBanner';

function getUserInitials(name) {
  if (!name || typeof name !== 'string') return 'CN';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppShell({ children }) {
  const { user, workspace, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition shrink-0 ${
      isActive
        ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30 shadow-sm'
        : 'text-slate-300 border border-transparent hover:bg-slate-800/80 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <SystemBanner />

      <header className="h-16 border-b border-slate-800/90 bg-slate-900/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/assignments"
            className="flex items-center gap-2.5 group shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 group-hover:bg-amber-400/25 transition">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              CampusNest
            </span>
          </Link>

          {workspace?.name && (
            <>
              <span className="hidden sm:inline-block h-5 w-px bg-slate-800" />
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/30 px-3 py-1 text-xs font-medium text-indigo-200 max-w-[220px]">
                <Building2 className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                <span className="truncate">{workspace.name}</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {user && (
            <Link
              to="/settings"
              className="hidden md:flex items-center gap-2.5 rounded-full border border-slate-800 bg-slate-950/70 pl-1.5 pr-3 py-1 hover:border-slate-700 transition"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/20 text-xs font-bold text-amber-300">
                {getUserInitials(user.name)}
              </span>
              <div className="text-left leading-tight">
                <div className="text-xs font-semibold text-white">{user.name}</div>
              </div>
              <span className="rounded-full bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                {user.role}
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row">
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-800/90 bg-slate-900/50 p-3 md:p-4 flex md:flex-col gap-1.5 overflow-x-auto">
          <div className="hidden md:block px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </div>
          <NavLink to="/assignments" end className={navLinkClass}>
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span>Assignments</span>
          </NavLink>
          <NavLink to="/assignments/new" className={navLinkClass}>
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>New Assignment</span>
          </NavLink>
          <NavLink to="/analytics" className={navLinkClass}>
            <BarChart3 className="h-4 w-4 shrink-0" />
            <span>Analytics</span>
          </NavLink>
          <NavLink to="/settings" className={navLinkClass}>
            <Settings className="h-4 w-4 shrink-0" />
            <span>Workspace</span>
          </NavLink>

          {isAdmin && (
            <>
              <div className="hidden md:block my-2 border-t border-slate-800" />
              <div className="hidden md:block px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Administration
              </div>
              <NavLink to="/admin/members" className={navLinkClass}>
                <Users className="h-4 w-4 shrink-0" />
                <span>Members</span>
              </NavLink>
              <NavLink to="/admin/audit-logs" className={navLinkClass}>
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Audit Logs</span>
              </NavLink>
            </>
          )}
        </aside>

        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}