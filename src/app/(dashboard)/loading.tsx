// Group-level fallback: shown instantly on navigation to any dashboard page
// that doesn't define its own loading.tsx, so the previous screen never sits
// frozen while the server renders. Pages with a bespoke skeleton override this.
export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="mx-auto max-w-6xl animate-pulse space-y-6 p-4 sm:p-6 lg:p-8"
    >
      <div className="space-y-3">
        <div className="h-8 w-64 max-w-full rounded bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-24 rounded-[13px] border border-[var(--line)] bg-white" />
        <div className="h-24 rounded-[13px] border border-[var(--line)] bg-white" />
        <div className="h-24 rounded-[13px] border border-[var(--line)] bg-white" />
      </div>
      <div className="h-80 rounded-[13px] border border-[var(--line)] bg-white" />
    </div>
  )
}
