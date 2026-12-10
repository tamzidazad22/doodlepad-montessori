import { Suspense } from 'react'
import { AdminErrorsClient } from './AdminErrorsClient'

export default function ErrorLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
        </div>
      }
    >
      <AdminErrorsClient />
    </Suspense>
  )
}
