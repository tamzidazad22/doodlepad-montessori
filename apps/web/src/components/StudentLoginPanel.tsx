'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type State =
  | { status: 'loading' }
  | { status: 'ready'; hasLogin: boolean; username: string | null; suggestion: string; pinHint: string; pin: string | null }
  | { status: 'error'; message: string }

/**
 * Sets up, resets or removes a student's own login. Students sign in with a username and password,
 * so a child without an email address can still use their portal.
 */
export default function StudentLoginPanel({
  studentId,
  name,
  onChanged,
}: {
  studentId: string
  name: string
  onChanged?: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const endpoint = `/api/students/${studentId}/login`

  const load = async () => {
    try {
      const res = await fetch(endpoint)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load the login.')
      setState({
        status: 'ready',
        hasLogin: data.hasLogin,
        username: data.username,
        suggestion: data.suggestion,
        pinHint: data.pinHint ?? '',
        pin: data.pin ?? null,
      })
      setUsername((u) => u || data.suggestion)
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : 'Could not load the login.' })
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not save the login.')
        return
      }
      setPassword('')
      setEditing(false)
      setMessage(data.updated ? 'Password changed.' : 'Login created.')
      await load()
      onChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Remove ${name}'s login? Their records stay.`)) return
    setBusy(true)
    setError('')
    const res = await fetch(endpoint, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data.error || 'Could not remove the login.')
      return
    }
    setMessage('Login removed.')
    await load()
    onChanged?.()
  }

  if (state.status === 'loading') return <p className="text-sm text-[var(--slate)]">Loading login…</p>
  if (state.status === 'error')
    return (
      <p role="alert" className="text-sm text-red-700">
        {state.message}
      </p>
    )

  const form = (
    <form onSubmit={save} className="mt-3 space-y-3">
      {!state.hasLogin && (
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor={`su-${studentId}`}>
            Username
          </label>
          <Input
            id={`su-${studentId}`}
            value={username}
            autoCapitalize="none"
            autoComplete="off"
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>
      )}
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor={`sp-${studentId}`}>
          {state.hasLogin ? 'New password' : 'Password'}
        </label>
        <Input
          id={`sp-${studentId}`}
          type="text"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <p className="mt-1 text-xs text-[var(--slate)]">
          Choose a 4-digit secret code for classroom tablets, or a password (8+ characters).
        </p>
        {state.pinHint && (
          <button
            type="button"
            onClick={() => setPassword(state.pinHint)}
            className="mt-2 inline-flex items-center rounded-full border border-[var(--line)] bg-white px-3 py-1 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
          >
            Use default PIN
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : state.hasLogin ? 'Change password' : 'Create login'}
        </Button>
        {state.hasLogin && (
          <Button type="button" variant="outline" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )

  return (
    <div className="rounded-[13px] border border-[var(--line)] bg-white p-4">
      <h3 className="text-sm font-semibold text-[var(--navy)]">{name}'s login</h3>
      {state.hasLogin ? (
        <>
          <div className="mt-2 rounded-md bg-[var(--bg-soft)] px-3 py-2 text-sm">
            <p><span className="text-[var(--slate)]">Username:</span> <strong>{state.username}</strong></p>
            <p className="mt-0.5"><span className="text-[var(--slate)]">PIN:</span> <strong>{(state.pin ?? state.pinHint) || '----'}</strong></p>
            <button
              type="button"
              className="mt-1.5 rounded px-2 py-0.5 text-xs font-medium text-[var(--navy)] hover:bg-white"
              onClick={() => void navigator.clipboard.writeText(`${state.username} / ${state.pin ?? state.pinHint}`)}
            >
              Copy login details
            </button>
          </div>
          {!editing && (
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                Change password
              </Button>
              <Button variant="outline" onClick={remove} disabled={busy}>
                Remove login
              </Button>
            </div>
          )}
          {editing && form}
        </>
      ) : editing ? (
        form
      ) : (
        <>
          <p className="mt-1 text-sm text-[var(--slate)]">
            No login yet. Create a username and password so {name} can use their portal.
          </p>
          <Button className="mt-3" variant="outline" onClick={() => setEditing(true)}>
            Set up login
          </Button>
        </>
      )}
      {message && (
        <p role="status" className="mt-2 text-sm text-[var(--emerald-dark)]">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
