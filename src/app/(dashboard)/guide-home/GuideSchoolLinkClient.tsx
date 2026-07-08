'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Link2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export default function GuideSchoolLinkClient() {
  const router = useRouter()
  const [operatorEmail, setOperatorEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleConnect = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError('')

    const res = await fetch('/api/guide-school-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorEmail }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Could not connect to this school.')
      setSaving(false)
      return
    }

    router.refresh()
  }

  return (
    <Card>
      <CardContent className="p-8">
        <div className="mx-auto max-w-xl">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--emerald-tint)] text-[var(--emerald-dark)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-black text-[var(--navy)]">Connect to your school</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
            Enter the school operator&apos;s email. If that operator has a school in Doodlepad, your guide account will connect to it.
          </p>

          <form onSubmit={handleConnect} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">School operator email</label>
              <Input
                type="email"
                value={operatorEmail}
                onChange={(event) => setOperatorEmail(event.target.value)}
                placeholder="operator@school.com"
                required
              />
            </div>

            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

            <Button type="submit" disabled={saving}>
              <Link2 className="mr-2 h-4 w-4" />
              {saving ? 'Connecting...' : 'Connect school'}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  )
}
