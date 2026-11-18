'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
export function FinishSchoolSetup() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div className="space-y-3"><Button disabled={busy} onClick={async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/onboarding/finish', { method: 'POST' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Setup could not be completed.')
      window.location.assign('/dashboard')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Setup could not be completed.')
      setBusy(false)
    }
  }}>{busy ? 'Finishing…' : 'Finish setup and open portal'}</Button>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</div>
}
