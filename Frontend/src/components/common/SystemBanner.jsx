export default function SystemBanner() {
  const appName = import.meta.env.VITE_APP_NAME || 'CampusNest';

  return (
    <div className="w-full bg-slate-950/90 border-b border-slate-800/80 px-4 sm:px-6 py-1.5 text-xs text-slate-400 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="font-medium text-slate-200 tracking-wide">{appName}</span>
        <span className="hidden sm:inline text-slate-500">
          &bull; Coursework &amp; AI Study Workspace
        </span>
      </div>
      <span className="text-[11px] text-slate-500">
        Tenant-Isolated Session
      </span>
    </div>
  );
}