'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LearningResource } from '@/lib/learning-workflow'
export function ResourceLinks({ items }: { items: LearningResource[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((r, i) => (
        <li key={i}>
          <a
            className="font-medium text-[var(--navy)] underline"
            href={r.file_id ? `/api/learning-files/${r.file_id}` : r.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {r.title}
            {r.file_id ? ' · Download' : ''}
          </a>
        </li>
      ))}
    </ul>
  )
}
export function ResourceEditor({
  items,
  onChange,
  files = [],
  sessionId,
}: {
  items: LearningResource[]
  onChange: (r: LearningResource[]) => void
  files?: { id: string; name: string }[]
  sessionId?: string
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.set('file', file)
      if (sessionId) form.set('session_id', sessionId)
      const res = await fetch('/api/learning-files', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Upload failed.')
      onChange([...items, data.resource])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Resources and files</legend>
      {items.map((r, i) => (
        <div key={i} className="flex flex-wrap gap-2">
          <Input
            aria-label={`Resource ${i + 1} title`}
            className="flex-1"
            value={r.title}
            onChange={(e) =>
              onChange(items.map((x, n) => (n === i ? { ...x, title: e.target.value } : x)))
            }
          />
          {r.file_id ? (
            <span className="self-center text-xs text-slate-500">Attached file</span>
          ) : (
            <Input
              aria-label={`Resource ${i + 1} link`}
              className="flex-1"
              type="url"
              value={r.url || ''}
              onChange={(e) =>
                onChange(items.map((x, n) => (n === i ? { ...x, url: e.target.value } : x)))
              }
            />
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => onChange(items.filter((_, n) => n !== i))}
          >
            Remove
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={items.length >= 30 || busy}
          onClick={() => onChange([...items, { title: '', url: '' }])}
        >
          Add resource link
        </Button>
        <label className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-medium">
          {busy ? 'Uploading…' : 'Upload file'}
          <input
            className="sr-only"
            type="file"
            disabled={busy || items.length >= 30}
            accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx"
            onChange={(e) => {
              void upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        {files.length > 0 && (
          <select
            aria-label="Reuse a school file"
            className="rounded-lg border border-[var(--line)] p-2 text-sm"
            value=""
            onChange={(e) => {
              const file = files.find((f) => f.id === e.target.value)
              if (file) onChange([...items, { title: file.name, file_id: file.id }])
            }}
          >
            <option value="">Reuse a school file</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Up to 10 MB per file. PDF, images, text and Office documents.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  )
}
