export default function RolesLoading() {
  return (
    <div className="p-8">
      <div className="mb-8">
        <div className="h-4 w-40 rounded bg-gray-200" />
        <div className="mt-3 h-9 w-56 rounded bg-gray-200" />
        <div className="mt-3 h-5 w-96 max-w-full rounded bg-gray-100" />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
            <div className="flex items-start gap-4 border-b border-gray-100 p-6">
              <div className="h-12 w-12 rounded-2xl bg-gray-200" />
              <div className="flex-1">
                <div className="h-6 w-40 rounded bg-gray-200" />
                <div className="mt-2 h-4 w-64 rounded bg-gray-100" />
              </div>
            </div>
            <div className="divide-y divide-gray-100">
              {Array.from({ length: 3 }).map((__, itemIndex) => (
                <div key={itemIndex} className="flex items-center gap-4 p-5">
                  <div className="h-10 w-10 rounded-xl bg-gray-100" />
                  <div className="h-5 flex-1 rounded bg-gray-100" />
                  <div className="h-6 w-16 rounded-full bg-gray-100" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
