export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading your school"
      className="mx-auto max-w-6xl animate-pulse space-y-6 p-4 sm:p-6 lg:p-8"
    >
      <div className="space-y-3">
        <div className="h-8 w-64 rounded bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
      </div>
      <div className="h-[28rem] rounded-[13px] border border-[var(--line)] bg-white" />
    </div>
  )
}
