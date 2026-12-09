'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { detectArchetype, normalizeModuleVisibility } from '@/lib/modules'
export default function SetupSchool({ name, timeZone, moduleVisibility }: { name: string; timeZone?: string; moduleVisibility?: unknown }) {
  const [model, setModel] = useState(detectArchetype(normalizeModuleVisibility(moduleVisibility)))
  const [zone, setZone] = useState(timeZone || 'UTC')
  useEffect(() => { if (!timeZone) setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC') }, [timeZone])
  const [value, setValue] = useState(name),
    [saving, setSaving] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  const router = useRouter()
  return (
    <form
      className="max-w-lg space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setSaving(true)
        setError('')
        setMessage('')
        try {
          const r = await fetch('/api/onboarding/school', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: value, archetype: model, time_zone: zone }),
          })
          const b = await r.json()
          if (!r.ok) throw new Error(b.error)
          setMessage('School details saved.')
          router.refresh()
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Your school could not be saved.')
        } finally {
          setSaving(false)
        }
      }}
    >
      <label className="block text-sm font-medium" htmlFor="setup-school-name">
        School name
      </label>
      <Input
        id="setup-school-name"
        value={value}
        maxLength={120}
        required
        onChange={(e) => setValue(e.target.value)}
      />
      <label className="block space-y-1 text-sm font-medium" htmlFor="setup-school-model">
        <span>School type</span>
        <select id="setup-school-model" value={model} onChange={(event) => setModel(event.target.value as typeof model)} className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2">
          <option value="microschool">Microschool</option><option value="hybrid_microschool">Hybrid Microschool</option><option value="childcare">Childcare</option><option value="elementary">Elementary</option><option value="custom">Custom</option>
        </select>
        <span className="block text-xs font-normal text-[var(--slate)]">
          Sets which features are switched on to start. Microschool: flexible, project-based learning. Hybrid Microschool: adds a gradebook and structured academics. Childcare: daily care logs, rooms and caregivers. Elementary: grade levels and a formal gradebook. Custom: you choose every feature. You can change this later in Settings.
        </span>
      </label>
      <label className="block space-y-1 text-sm font-medium" htmlFor="setup-school-timezone">
        <span>Time zone</span><Input id="setup-school-timezone" value={zone} required onChange={(event) => setZone(event.target.value)} />
        <span className="block text-xs text-[var(--slate)]">Use your school’s time zone, for example America/Toronto or America/New_York.</span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-emerald-700">
          {message}
        </p>
      )}
      <Button disabled={saving} type="submit">
        {saving ? 'Saving…' : 'Save school details'}
      </Button>
    </form>
  )
}
