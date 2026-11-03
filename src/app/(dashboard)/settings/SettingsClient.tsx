'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import SchoolPayments from '@/components/SchoolPayments'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { MODULE_SETTINGS, normalizeModuleVisibility, type ModuleVisibility } from '@/lib/modules'
import { PAYMENT_CURRENCIES } from '@/lib/payments'
import {
  DEFAULT_CURRENCY,
  DEFAULT_TIME_ZONE,
  INSTRUCTIONS_MAX,
  NAME_MAX,
} from '@/lib/school-settings'

type School = {
  id: string
  name: string
  time_zone?: string | null
  currency?: string | null
  payment_instructions?: string | null
  module_visibility?: Record<string, unknown> | null
} | null

const fieldClass = 'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm'
const labelClass = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const hintClass = 'mt-1 text-xs text-[var(--slate)]'

/** Every IANA time zone the browser knows, with the school's current one always included. */
function timeZoneOptions(current: string) {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf
  const all = supported ? supported('timeZone') : []
  return all.includes(current) ? all : [current, ...all]
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="text-lg font-bold text-[var(--navy)]">{title}</h2>
      {description && (
        <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--slate)]">{description}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export default function SettingsClient({ initialSchool }: { initialSchool: School }) {
  const router = useRouter()
  const [name, setName] = useState(initialSchool?.name || '')
  const [timeZone, setTimeZone] = useState(initialSchool?.time_zone || DEFAULT_TIME_ZONE)
  const [currency, setCurrency] = useState(initialSchool?.currency || DEFAULT_CURRENCY)
  const [instructions, setInstructions] = useState(initialSchool?.payment_instructions || '')
  const [moduleVisibility, setModuleVisibility] = useState<ModuleVisibility>(
    normalizeModuleVisibility(initialSchool?.module_visibility),
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  // The device's own time zone, read after hydration so the server and browser markup agree.
  const browserZone = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    () => '',
  )
  const zones = useMemo(() => timeZoneOptions(timeZone), [timeZone])

  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setSaved(false)
    }

  const save = async () => {
    setSaving(true)
    setSaved(false)
    setError('')
    setPending(false)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          time_zone: timeZone,
          currency,
          payment_instructions: instructions,
          module_visibility: moduleVisibility,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Your settings could not be saved. Please try again.')
        return
      }
      setSaved(true)
      setPending(Boolean(data.pendingUpdate))
      // Refresh the server-rendered menu so hidden features disappear straight away.
      router.refresh()
    } catch {
      setError('Your settings could not be saved. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-operator)]">
        Operator workspace
      </p>
      <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Settings</h1>
      <p className="mt-2 text-[var(--slate)]">
        Your school’s details, how families pay, and which features you use.
      </p>

      <div className="mt-8">
        <Section title="School">
          <Card>
            <CardContent className="space-y-5 p-6">
              <div>
                <label htmlFor="school-name" className={labelClass}>
                  School name *
                </label>
                <Input
                  id="school-name"
                  value={name}
                  maxLength={NAME_MAX}
                  required
                  onChange={(e) => edit(setName)(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="school-zone" className={labelClass}>
                  Time zone
                </label>
                <select
                  id="school-zone"
                  className={fieldClass}
                  value={timeZone}
                  onChange={(e) => edit(setTimeZone)(e.target.value)}
                >
                  {zones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
                <p className={hintClass}>
                  Sessions, attendance and “today” follow this time zone, for guides, students and
                  families. Sessions already scheduled keep the time zone they were created in.
                </p>
                {browserZone && browserZone !== timeZone && (
                  <button
                    type="button"
                    className="mt-1 text-xs font-semibold text-[var(--navy)] underline"
                    onClick={() => edit(setTimeZone)(browserZone)}
                  >
                    Use this device’s time zone ({browserZone.replaceAll('_', ' ')})
                  </button>
                )}
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section
          title="Payments"
          description="Invoices default to your currency. Families see your payment instructions next to their open invoices."
        >
          <div className="space-y-4">
            <Card>
              <CardContent className="space-y-5 p-6">
                <div>
                  <label htmlFor="school-currency" className={labelClass}>
                    Currency
                  </label>
                  <select
                    id="school-currency"
                    className={`${fieldClass} max-w-[200px]`}
                    value={currency}
                    onChange={(e) => edit(setCurrency)(e.target.value)}
                  >
                    {PAYMENT_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <p className={hintClass}>
                    You can still pick another currency on a single invoice.
                  </p>
                </div>
                <div>
                  <label htmlFor="school-instructions" className={labelClass}>
                    How families can pay
                  </label>
                  <Textarea
                    id="school-instructions"
                    className="h-28"
                    maxLength={INSTRUCTIONS_MAX}
                    placeholder={
                      'Bank transfer to XYZ Kindergarten\nAccount 12345678, sort code 00-00-00\nUse your family name as the reference'
                    }
                    value={instructions}
                    onChange={(e) => edit(setInstructions)(e.target.value)}
                  />
                  <p className={hintClass}>
                    Shown on the family’s Billing page. Leave empty if you only take online
                    payments.
                  </p>
                </div>
              </CardContent>
            </Card>
            <SchoolPayments />
          </div>
        </Section>

        <Section
          title="Features"
          description="Hide features your school does not use. They disappear from menus for you, guides, students and families."
        >
          <div className="grid gap-3 md:grid-cols-2">
            {MODULE_SETTINGS.map((item) => {
              const on = moduleVisibility[item.key]
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => {
                    setModuleVisibility((current) => ({
                      ...current,
                      [item.key]: !current[item.key],
                    }))
                    setSaved(false)
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors ${on ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : 'border-[var(--line)] bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-bold text-[var(--navy)]">{item.label}</p>
                      <p className="mt-1 text-sm leading-6 text-[var(--slate)]">
                        {item.description}
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 rounded-full px-2.5 py-1 text-xs font-bold ${on ? 'bg-white text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}
                    >
                      {on ? 'On' : 'Hidden'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </Section>
      </div>

      <div className="mt-8 space-y-3 border-t border-[var(--line)] pt-6">
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {saved && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
          >
            <CheckCircle2 className="h-4 w-4" />
            {pending
              ? 'Saved your school name and features. Time zone, currency and payment instructions will save once the latest database update is applied.'
              : 'Settings saved.'}
          </p>
        )}
        <Button onClick={save} disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
    </div>
  )
}
