import { useAuth } from '../context/AuthContext';
import AppShell from '../components/layout/AppShell';

export default function WorkspaceSettingsPage() {
  const { user, workspace } = useAuth();

  return (
    <AppShell>
      <div className="max-w-2xl">
        <h1 className="text-2xl font-bold text-white">Workspace & Session</h1>
        <p className="mt-1 text-sm text-slate-400">
          Active tenant isolation details and authenticated session metadata.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4 text-sm">
          <div className="flex justify-between border-b border-slate-800 pb-3">
            <span className="text-slate-400">Workspace Name</span>
            <span className="font-semibold text-white">{workspace?.name || '\u2014'}</span>
          </div>
          <div className="flex justify-between border-b border-slate-800 pb-3">
            <span className="text-slate-400">Workspace Slug</span>
            <span className="font-mono text-xs text-amber-300">{workspace?.slug || '\u2014'}</span>
          </div>
          <div className="flex justify-between border-b border-slate-800 pb-3">
            <span className="text-slate-400">Signed-in User</span>
            <span className="font-medium text-white">{user?.name || '\u2014'}</span>
          </div>
          <div className="flex justify-between border-b border-slate-800 pb-3">
            <span className="text-slate-400">Email</span>
            <span className="text-slate-200">{user?.email || '\u2014'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Role</span>
            <span className="uppercase font-mono text-xs text-amber-300">{user?.role || '\u2014'}</span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}