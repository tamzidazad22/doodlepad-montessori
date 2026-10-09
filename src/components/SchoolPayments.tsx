'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
type Status = {
  configured: boolean
  connected: boolean
  chargesEnabled?: boolean
  payoutsEnabled?: boolean
  livemode?: boolean
  error?: string
}
export default function SchoolPayments() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function refresh() {
    try {
      const response = await fetch('/api/stripe/connect', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load payment settings.')
      setStatus(data)
      setMessage('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load payment settings.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch('/api/stripe/connect', { cache: 'no-store' })
        const data = await response.json()
        if (cancelled) return
        if (!response.ok) throw new Error(data.error || 'Could not load payment settings.')
        setStatus(data)
        const result = new URLSearchParams(window.location.search).get('stripe')
        if (result === 'failed') setMessage('Stripe could not be connected. Please try again.')
        if (result === 'cancelled')
          setMessage('Stripe connection was cancelled. You can connect when ready.')
      } catch (error) {
        if (!cancelled)
          setMessage(error instanceof Error ? error.message : 'Could not load payment settings.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])
  async function connect() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/stripe/connect', { method: 'POST' })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error || 'Could not connect Stripe.')
      window.location.assign(data.url)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect Stripe.')
      setBusy(false)
    }
  }
  const ready = status?.chargesEnabled && status?.payoutsEnabled
  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-lg font-bold text-[var(--navy)]">Parent payments</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
          Create a Stripe account for your school, then connect it here to accept invoice payments.
          Parents pay securely through Stripe, and payments go directly to your school.
        </p>
        <p
          className={`mt-4 text-sm font-semibold ${ready ? 'text-[var(--emerald-dark)]' : 'text-[var(--slate)]'}`}
        >
          {!status
            ? 'Checking payment setup…'
            : !status.configured
              ? 'Online payments are awaiting Doodlepad’s Stripe setup.'
              : ready
                ? `Stripe connected · ${status.livemode ? 'Live payments' : 'Test mode — no real payments'}`
                : status.connected
                  ? 'Stripe connected · Finish verification and bank details in Stripe.'
                  : 'Stripe is not connected.'}
        </p>
        {message && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {message}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {!status?.connected && (
            <a
              className="text-sm font-semibold text-[var(--navy)] underline"
              href="https://dashboard.stripe.com/register"
              target="_blank"
              rel="noopener noreferrer"
            >
              Create a Stripe account
            </a>
          )}
          {status && !status.connected && (
            <Button disabled={busy || !status.configured} onClick={connect}>
              {busy ? 'Opening Stripe…' : 'Connect Stripe'}
            </Button>
          )}
          {status?.connected && (
            <a
              className="text-sm font-semibold text-[var(--navy)] underline"
              href="https://dashboard.stripe.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Stripe
            </a>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void refresh()
            }}
          >
            {busy ? 'Checking…' : 'Refresh status'}
          </Button>
        </div>
        <p className="mt-4 text-xs leading-5 text-[var(--slate)]">
          Your school manages bank details, refunds, and payouts in Stripe. Doodlepad never stores
          card details.
        </p>
      </CardContent>
    </Card>
  )
}
