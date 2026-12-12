'use client'

import { useEffect } from 'react'
import { reportClientError } from '@/lib/client-error-logger'
import { captureClientException } from '@/lib/telemetry/client'
import { Button } from '@/components/ui/button'
import { AlertCircle, RefreshCw, Home } from 'lucide-react'
import Link from 'next/link'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportClientError({
      endpoint: typeof window !== 'undefined' ? window.location.pathname : '/dashboard',
      error,
      metadata: {
        digest: error.digest,
        boundary: 'dashboard-error.tsx',
      },
    })
    captureClientException(error, { boundary: 'dashboard-error.tsx', digest: error.digest })
  }, [error])

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 border border-red-100 shadow-xs">
        <AlertCircle className="h-7 w-7" />
      </div>
      <h2 className="text-xl font-bold text-[var(--navy)]">Something went wrong</h2>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        An unexpected error occurred while loading this view. The issue has been automatically logged for the team.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button
          onClick={() => reset()}
          className="inline-flex items-center gap-2 bg-[var(--navy)] hover:bg-[var(--navy)]/90 text-white"
        >
          <RefreshCw className="h-4 w-4" />
          Try Again
        </Button>
        <Link href="/">
          <Button variant="outline" className="inline-flex items-center gap-2">
            <Home className="h-4 w-4" />
            Go to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  )
}
