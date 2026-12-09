'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { GoogleIcon } from '@/components/icons/GoogleIcon'
import { Badge } from '@/components/ui/badge'

type GoogleStatus = {
  connected: boolean
  email?: string
  hasCredentials?: boolean
}

export default function IntegrationsSettings() {
  const [googleStatus, setGoogleStatus] = useState<GoogleStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [disconnecting, setDisconnecting] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    fetch('/api/integrations/google/status')
      .then((res) => res.json())
      .then((data: GoogleStatus) => {
        setGoogleStatus(data)
      })
      .catch(() => {
        setGoogleStatus({ connected: false })
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  const handleDisconnect = async () => {
    setDisconnecting(true)
    setNotice(null)
    try {
      const res = await fetch('/api/integrations/google/disconnect', { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to disconnect')
      setGoogleStatus({ connected: false })
      setNotice({ kind: 'ok', text: 'Google Workspace disconnected successfully.' })
    } catch {
      setNotice({ kind: 'error', text: 'Could not disconnect Google Workspace. Please try again.' })
    } finally {
      setDisconnecting(false)
    }
  }

  const handleConnect = () => {
    window.location.href = '/api/integrations/google/auth?returnTo=/settings'
  }

  return (
    <Card>
      <CardContent className="p-6">
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`mb-5 rounded-lg px-4 py-3 text-sm ${
              notice.kind === 'error'
                ? 'border border-red-200 bg-red-50 text-red-700'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {notice.text}
          </div>
        )}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-2xs">
              <GoogleIcon className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm font-semibold text-[var(--navy)]">Google Workspace (Calendar & Meet)</h3>
                {loading ? (
                  <span className="h-5 w-20 rounded-full bg-slate-100 animate-pulse inline-block" />
                ) : googleStatus?.connected ? (
                  <Badge variant="success" className="gap-1.5 font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                    Connected as {googleStatus.email}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="font-medium text-slate-600">
                    Not connected
                  </Badge>
                )}
              </div>
              <p className="max-w-lg text-xs leading-relaxed text-[var(--slate)]">
                Sync scheduled classes to Google Calendar and generate authenticated 1-click Google Meet video rooms.
              </p>
            </div>
          </div>
          <div className="shrink-0 sm:self-center">
            {loading ? (
              <div className="h-9 w-28 rounded-lg bg-slate-100 animate-pulse" />
            ) : googleStatus?.connected ? (
              <Button
                type="button"
                variant="outline"
                disabled={disconnecting}
                onClick={handleDisconnect}
                className="text-xs font-medium text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 border-red-200"
              >
                {disconnecting ? 'Disconnecting…' : 'Disconnect'}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleConnect}
                className="gap-2 text-xs font-semibold"
              >
                <GoogleIcon className="h-3.5 w-3.5" />
                Connect Google Account
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
