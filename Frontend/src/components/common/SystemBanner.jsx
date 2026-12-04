export default function SystemBanner() {
  const appName = import.meta.env.VITE_APP_NAME || 'CampusNest';
  const envName = (
    import.meta.env.VITE_APP_ENV ||
    import.meta.env.MODE ||
    'development'
  ).toUpperCase();

  return (
    <div className="w-full bg-slate-900 border-b border-amber-400/25 px-4 py-1.5 text-xs text-slate-300 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        <span className="font-semibold text-white tracking-wide">{appName}</span>
        <span className="text-slate-400">• Secure Course AI Workspace</span>
      </div>
      <span className="rounded bg-amber-400/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
        {envName}
      </span>
    </div>
  );
}