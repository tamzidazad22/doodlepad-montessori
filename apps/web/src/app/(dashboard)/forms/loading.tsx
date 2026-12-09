export default function FormsLoading() {
  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <div className="h-4 w-32 rounded bg-[var(--line)]" />
          <div className="mt-3 h-9 w-40 rounded bg-[var(--line)]" />
          <div className="mt-3 h-5 w-[420px] max-w-full rounded bg-[var(--line)]" />
        </div>
        <div className="h-10 w-28 rounded-[10px] bg-[var(--line)]" />
      </div>
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-24 rounded-[13px] border border-[var(--line)] bg-white" />
        ))}
      </div>
      <div className="space-y-4">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-36 rounded-[13px] border border-[var(--line)] bg-white" />
        ))}
      </div>
    </div>
  )
}
