export default function RolesLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="h-3 w-28 rounded bg-gray-200" />
          <div className="mt-2 h-8 w-56 rounded bg-gray-200" />
          <div className="mt-2 h-4 w-80 max-w-full rounded bg-gray-100" />
        </div>
        <div className="h-10 w-44 rounded-[10px] bg-gray-200" />
      </div>

      <div className="flex gap-6 border-b border-[var(--line)] pb-3">
        <div className="h-5 w-40 rounded bg-gray-200" />
        <div className="h-5 w-48 rounded bg-gray-100" />
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="h-10 w-full rounded-[9px] bg-gray-100" />
        <div className="h-10 w-40 rounded-[9px] bg-gray-100" />
      </div>

      <div className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
        <div className="h-10 border-b border-[var(--line)] bg-[var(--bg-soft)]" />
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-[var(--line)] p-5 last:border-b-0">
            <div className="h-9 w-9 rounded-full bg-gray-100" />
            <div className="h-4 flex-1 rounded bg-gray-100" />
            <div className="h-5 w-20 rounded-full bg-gray-100" />
            <div className="h-5 w-16 rounded-full bg-gray-100" />
            <div className="h-8 w-24 rounded-[9px] bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
