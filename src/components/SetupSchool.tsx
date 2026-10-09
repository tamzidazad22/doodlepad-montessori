'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
export default function SetupSchool({ name }: { name: string }) {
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
            body: JSON.stringify({ name: value }),
          })
          const b = await r.json()
          if (!r.ok) throw new Error(b.error)
          setMessage('School name saved.')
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
        {saving ? 'Saving…' : 'Save school name'}
      </Button>
    </form>
  )
}
