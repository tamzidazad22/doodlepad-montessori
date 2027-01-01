'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { GRADE_NAME_MAX, missingStandardGrades } from '@/lib/grades'

type Grade = { id: string; name: string; admission_fee: number | null; students: number }

const labelClass = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const hintClass = 'mt-1 text-xs text-[var(--slate)]'

async function call(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: 'no-store', ...init })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
  return data as { grades: Grade[] }
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

function GradeRow({
  grade,
  currency,
  onChange,
  onError,
}: {
  grade: Grade
  currency: string
  onChange: (grades: Grade[]) => void
  onError: (message: string) => void
}) {
  const original = grade.admission_fee == null ? '' : String(grade.admission_fee)
  const [fee, setFee] = useState(original)
  const [busy, setBusy] = useState(false)

  async function run(body: unknown) {
    setBusy(true)
    onError('')
    try {
      onChange((await call(`/api/grades/${grade.id}`, send('PATCH', body))).grades)
    } catch (error) {
      onError(error instanceof Error ? error.message : 'The age range could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-wrap items-end gap-3 border-t border-[var(--line)] py-3 first:border-t-0">
      <div className="min-w-[140px] flex-1">
        <p className="text-sm font-semibold text-[var(--navy)]">{grade.name}</p>
        <p className="text-xs text-[var(--slate)]">
          {grade.students === 1 ? '1 child' : `${grade.students} children`}
        </p>
      </div>
      <div>
        <label htmlFor={`fee-${grade.id}`} className={labelClass}>
          Admission fee ({currency})
        </label>
        <Input
          id={`fee-${grade.id}`}
          className="w-[160px]"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="No fee"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={busy || fee === original}
        onClick={() => run({ admission_fee: fee })}
      >
        Save fee
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Remove ${grade.name}? Children in it keep their age range.`)) void run({ archived: true })
        }}
      >
        Remove
      </Button>
    </li>
  )
}

/** The school's grades and the one-time admission fee for each. Saves as you go. */
export default function SchoolGrades({ currency }: { currency: string }) {
  const [grades, setGrades] = useState<Grade[] | null>(null)
  const [name, setName] = useState('')
  const [fee, setFee] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    void call('/api/grades')
      .then((data) => !cancelled && setGrades(data.grades))
      .catch((error) => {
        if (cancelled) return
        setGrades([])
        setMessage(error instanceof Error ? error.message : 'Age ranges could not be loaded.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function add(body: unknown, after?: () => void) {
    setBusy(true)
    setMessage('')
    try {
      setGrades((await call('/api/grades', send('POST', body))).grades)
      after?.()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The age range could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const list = grades ?? []
  const canAddStandard = grades !== null && missingStandardGrades(list).length > 0

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        {grades === null ? (
          <p className="text-sm text-[var(--slate)]">Loading age ranges…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-[var(--slate)]">
            No age ranges yet. Add the age ranges your school serves and set an admission fee where needed.
          </p>
        ) : (
          <ul>
            {list.map((grade) => (
              <GradeRow
                key={`${grade.id}:${grade.admission_fee}`}
                grade={grade}
                currency={currency}
                onChange={setGrades}
                onError={setMessage}
              />
            ))}
          </ul>
        )}

        <form
          className="flex flex-wrap items-end gap-3 border-t border-[var(--line)] pt-5"
          onSubmit={(e) => {
            e.preventDefault()
            void add({ name, admission_fee: fee }, () => {
              setName('')
              setFee('')
            })
          }}
        >
          <div className="min-w-[160px] flex-1">
            <label htmlFor="new-grade-name" className={labelClass}>
              New age range
            </label>
            <Input
              id="new-grade-name"
              maxLength={GRADE_NAME_MAX}
              placeholder="Primary (3-6y)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="new-grade-fee" className={labelClass}>
              Admission fee ({currency})
            </label>
            <Input
              id="new-grade-fee"
              className="w-[160px]"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="No fee"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy || !name.trim()}>
            Add age range
          </Button>
          {canAddStandard && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => add({ standard: true })}>
              Add standard age ranges
            </Button>
          )}
        </form>
        <p className={hintClass}>
          The admission fee is paid once per child before they join. A new fee applies to children
          admitted from now on. Invoices already sent keep their amount. Leave the fee empty for an
          age range with no admission fee.
        </p>
        {message && (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
