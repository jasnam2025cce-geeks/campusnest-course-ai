import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  PlusCircle,
  BarChart3,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SystemBanner from '../common/SystemBanner';

export default function AppShell({ children }) {
  const { user, workspace, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <SystemBanner />

      <header className="h-14 border-b border-slate-800 bg-slate-900/90 px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/assignments" className="text-base font-bold tracking-tight text-white">
            CampusNest
          </Link>
          {workspace?.name && (
            <span className="hidden sm:inline-block rounded-full bg-indigo-950 border border-indigo-500/40 px-3 py-0.5 text-xs text-indigo-200">
              {workspace.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <div className="text-right hidden md:block">
              <div className="text-xs font-semibold text-white">{user.name}</div>
              <div className="text-[11px] uppercase tracking-wider text-amber-300">{user.role}</div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row">
        <aside className="w-full md:w-60 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-900/60 p-3 flex md:flex-col gap-1 overflow-x-auto">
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

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}