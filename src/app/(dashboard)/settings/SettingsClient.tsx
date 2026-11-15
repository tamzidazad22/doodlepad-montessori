'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import AccountSettings from '@/components/AccountSettings'
import SchoolGrades from '@/components/SchoolGrades'
import SchoolPayments from '@/components/SchoolPayments'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  MODULE_CATEGORIES,
  MODULE_SETTINGS,
  ARCHETYPE_PRESETS,
  ARCHETYPE_LABELS,
  detectArchetype,
  normalizeModuleVisibility,
  type ModuleKey,
  type ModuleVisibility,
  type SchoolArchetype,
} from '@/lib/modules'
import { PAYMENT_CURRENCIES } from '@/lib/payments'
import { GENERATE_FROM_DAY, GENERATION_DAYS } from '@/lib/recurring-billing'
import {
  DEFAULT_CURRENCY,
  DEFAULT_TIME_ZONE,
  ADDRESS_MAX,
  INSTRUCTIONS_MAX,
  NAME_MAX,
  PHONE_MAX,
  schoolLogoUrl,
} from '@/lib/school-settings'

type School = {
  id: string
  name: string
  time_zone?: string | null
  currency?: string | null
  monthly_fee?: number | string | null
  recurring_enabled?: boolean | null
  invoice_reminders?: boolean | null
  invoice_generation_day?: number | null
  payment_instructions?: string | null
  contact_email?: string | null
  phone?: string | null
  address?: string | null
  website?: string | null
  logo_path?: string | null
  module_visibility?: Record<string, unknown> | null
} | null

const fieldClass = 'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm'
const labelClass = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const hintClass = 'mt-1 text-xs text-[var(--slate)]'

const ARCHETYPE_CARDS: Array<{
  id: SchoolArchetype
  emoji: string
  title: string
  subtitle: string
  description: string
  navPreview: string
  dashboardPreview: string
}> = [
  {
    id: 'microschool',
    emoji: '🎒',
    title: 'Microschool & Studio',
    subtitle: 'Hero Model',
    description: 'Living portfolios, mixed-age mastery, Socratic inquiry & ESA vouchers.',
    navPreview: 'Studio Operations & Inquiry',
    dashboardPreview: 'Portfolios, Quests & ESA',
  },
  {
    id: 'childcare',
    emoji: '🧸',
    title: 'Early Childhood & Daycare',
    subtitle: 'Care Focus',
    description: 'Daily infant/toddler care logs, door kiosk PIN, photo feed & tuition.',
    navPreview: 'Care & Kiosk',
    dashboardPreview: 'Caregivers, Ratios & Daily Logs',
  },
  {
    id: 'elementary',
    emoji: '🏫',
    title: 'Elementary Academy',
    subtitle: 'Academic Focus',
    description: 'Traditional gradebook & report cards, subject timetables, state compliance.',
    navPreview: 'Academics & Gradebook',
    dashboardPreview: 'Period Attendance & Standards',
  },
  {
    id: 'custom',
    emoji: '🧩',
    title: 'Custom Lego Stack',
    subtitle: 'Tailored',
    description: 'Fully bespoke stack tailored to hybrid learning or co-op models.',
    navPreview: 'Custom Layout',
    dashboardPreview: 'Tailored to Active Modules',
  },
]

const CATEGORY_META: Record<string, { emoji: string; title: string }> = {
  academics: { emoji: '📚', title: 'Academics & Pedagogy' },
  care: { emoji: '🧸', title: 'Daily Care & Well-being' },
  operations: { emoji: '⏰', title: 'Operations & Rhythms' },
  finances: { emoji: '💳', title: 'Finances & Tuition' },
  community: { emoji: '🤝', title: 'Community & Compliance' },
}

const MODULE_ICONS: Record<ModuleKey, string> = {
  portfolios: '📁',
  curriculum: '🧭',
  gradebook: '📊',
  daily_care: '🍼',
  health_safety: '🛡️',
  attendance: '⏰',
  scheduling: '📅',
  billing: '💳',
  vouchers_esa: '🏛️',
  feed: '📸',
  forms: '📝',
}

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

export default function SettingsClient({
  initialSchool,
  email,
}: {
  initialSchool: School
  email: string
}) {
  const router = useRouter()
  const [name, setName] = useState(initialSchool?.name || '')
  const [timeZone, setTimeZone] = useState(initialSchool?.time_zone || DEFAULT_TIME_ZONE)
  const [currency, setCurrency] = useState(initialSchool?.currency || DEFAULT_CURRENCY)
  const [monthlyFee, setMonthlyFee] = useState(
    initialSchool?.monthly_fee ? String(Number(initialSchool.monthly_fee)) : '',
  )
  // Schools that set a fee before this switch existed keep billing it.
  const [recurring, setRecurring] = useState(
    initialSchool?.recurring_enabled ?? Boolean(initialSchool?.monthly_fee),
  )
  const [generationDay, setGenerationDay] = useState(
    String(initialSchool?.invoice_generation_day || GENERATE_FROM_DAY),
  )
  const [reminders, setReminders] = useState(initialSchool?.invoice_reminders !== false)
  const [instructions, setInstructions] = useState(initialSchool?.payment_instructions || '')
  const [contactEmail, setContactEmail] = useState(initialSchool?.contact_email || '')
  const [phone, setPhone] = useState(initialSchool?.phone || '')
  const [address, setAddress] = useState(initialSchool?.address || '')
  const [website, setWebsite] = useState(initialSchool?.website || '')
  const [logoUrl, setLogoUrl] = useState(schoolLogoUrl(initialSchool?.logo_path))
  const [logoBusy, setLogoBusy] = useState(false)
  const [logoError, setLogoError] = useState('')
  const [moduleVisibility, setModuleVisibility] = useState<ModuleVisibility>(
    normalizeModuleVisibility(initialSchool?.module_visibility),
  )
  const currentArchetype = detectArchetype(moduleVisibility)
  const [archetypeFeedback, setArchetypeFeedback] = useState<string | null>(null)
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
          monthly_fee: monthlyFee,
          recurring_enabled: recurring,
          invoice_reminders: reminders,
          invoice_generation_day: generationDay,
          payment_instructions: instructions,
          contact_email: contactEmail,
          phone,
          address,
          website,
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

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return
    setLogoBusy(true)
    setLogoError('')
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/settings/logo', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return setLogoError(data.error || 'The logo could not be uploaded. Try again.')
      setLogoUrl(data.logoUrl)
      router.refresh()
    } catch {
      setLogoError('The logo could not be uploaded. Check your connection and try again.')
    } finally {
      setLogoBusy(false)
    }
  }

  const removeLogo = async () => {
    setLogoBusy(true)
    setLogoError('')
    try {
      const res = await fetch('/api/settings/logo', { method: 'DELETE' })
      if (!res.ok) return setLogoError('The logo could not be removed. Try again.')
      setLogoUrl(null)
      router.refresh()
    } catch {
      setLogoError('The logo could not be removed. Check your connection and try again.')
    } finally {
      setLogoBusy(false)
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
                <p className={labelClass}>Logo</p>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-16 w-28 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg-soft)]">
                    {logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoUrl}
                        alt="School logo"
                        className="max-h-14 max-w-24 object-contain"
                      />
                    ) : (
                      <span className="text-xs text-[var(--slate)]">No logo</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex h-10 cursor-pointer items-center rounded-[10px] border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] ${logoBusy ? 'pointer-events-none opacity-60' : ''}`}
                    >
                      {logoBusy ? 'Working…' : logoUrl ? 'Replace logo' : 'Upload logo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={logoBusy}
                        onChange={(e) => {
                          void uploadLogo(e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {logoUrl && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={logoBusy}
                        onClick={removeLogo}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
                <p className={hintClass}>
                  PNG, JPEG or WebP under 1 MB. Shown to families and in emails. Saved right away.
                </p>
                {logoError && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {logoError}
                  </p>
                )}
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
                  Sessions, attendance and “today” follow this time zone, for teachers, students and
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
              <div className="border-t border-[var(--line)] pt-5">
                <p className="text-sm font-semibold text-[var(--navy)]">Contact details</p>
                <p className={hintClass}>
                  Families see these on their Billing page, and replies to Doodlepad emails go to
                  the contact email.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="school-email" className={labelClass}>
                      Contact email
                    </label>
                    <Input
                      id="school-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => edit(setContactEmail)(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="school-phone" className={labelClass}>
                      Phone
                    </label>
                    <Input
                      id="school-phone"
                      type="tel"
                      maxLength={PHONE_MAX}
                      value={phone}
                      onChange={(e) => edit(setPhone)(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="school-address" className={labelClass}>
                      Address
                    </label>
                    <Textarea
                      id="school-address"
                      className="h-20"
                      maxLength={ADDRESS_MAX}
                      value={address}
                      onChange={(e) => edit(setAddress)(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="school-website" className={labelClass}>
                      Website
                    </label>
                    <Input
                      id="school-website"
                      inputMode="url"
                      placeholder="school.org"
                      value={website}
                      onChange={(e) => edit(setWebsite)(e.target.value)}
                    />
                  </div>
                </div>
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
                  <label className="flex items-start gap-3 text-sm font-medium text-[var(--navy)]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={recurring}
                      onChange={(e) => edit(setRecurring)(e.target.checked)}
                    />
                    <span>
                      Charge recurring tuition
                      <span className={`${hintClass} block font-normal`}>
                        Turn this on if families pay every month. Leave it off if your school only
                        charges the one-time admission fee.
                      </span>
                    </span>
                  </label>
                </div>
                {recurring && (
                  <>
                <div>
                  <label htmlFor="school-monthly-fee" className={labelClass}>
                    Monthly fee per child
                  </label>
                  <Input
                    id="school-monthly-fee"
                    className="max-w-[200px]"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="450.00"
                    value={monthlyFee}
                    onChange={(e) => edit(setMonthlyFee)(e.target.value)}
                  />
                  <p className={hintClass}>
                    Doodlepad drafts a tuition invoice for every family before the 1st of each month,
                    due on the 1st. You review and send each one from Billing. If you leave this empty,
                    drafts start at 0 and you set each amount before sending.
                  </p>
                </div>
                <div>
                  <label htmlFor="school-generation-day" className={labelClass}>
                    Prepare next month&apos;s invoices on day
                  </label>
                  <select
                    id="school-generation-day"
                    className={`${fieldClass} max-w-[200px]`}
                    value={generationDay}
                    onChange={(e) => edit(setGenerationDay)(e.target.value)}
                  >
                    {Array.from(
                      { length: GENERATION_DAYS.max - GENERATION_DAYS.min + 1 },
                      (_, i) => i + GENERATION_DAYS.min,
                    ).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <p className={hintClass}>
                    From this day of each month, drafts for the next month are created for every
                    family. Choose a day early enough to review them before the 1st.
                  </p>
                </div>
                  </>
                )}
                <div>
                  <label className="flex items-start gap-3 text-sm font-medium text-[var(--navy)]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={reminders}
                      onChange={(e) => edit(setReminders)(e.target.checked)}
                    />
                    <span>
                      Email reminders for unpaid invoices
                      <span className={`${hintClass} block font-normal`}>
                        Families get one email a few days before the due date and one a few days
                        after it. Each invoice is also emailed when you send it.
                      </span>
                    </span>
                  </label>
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
          title="Grades and admission fees"
          description="Families pay a one-time admission fee for each child before the child joins. Set the fee for each grade."
        >
          <SchoolGrades currency={currency} />
        </Section>

        <Section
          title="School Model & Lego Modules"
          description="Choose an operational archetype preset or configure custom Lego bricks for your school. Disabled modules are gracefully hidden across all staff, student, and family portals."
        >
          {/* Holistic Configuration Visual Banner */}
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--emerald)]/30 bg-[var(--emerald-tint)]/40 p-3.5 text-xs text-[var(--navy)]">
            <span className="text-base select-none">🧩</span>
            <p className="leading-relaxed">
              <strong className="font-semibold text-[var(--navy)]">Holistic Operator Experience:</strong>{' '}
              Selecting an archetype configures both your module Lego-bricks and your entire Operator Experience
              (sidebar navigation groupings, dashboard telemetry cards, and terminology).
            </p>
          </div>

          {archetypeFeedback && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-[var(--emerald)] bg-white p-3 text-xs text-[var(--emerald-dark)] shadow-xs">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">✓</span>
                <span className="font-medium">{archetypeFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setArchetypeFeedback(null)}
                className="px-1 text-xs font-bold text-[var(--slate)] hover:text-[var(--navy)]"
              >
                ✕
              </button>
            </div>
          )}

          {/* Archetype Preset Cards */}
          <div className="mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                Operational Archetype Preset
              </p>
              <span className="text-xs font-semibold text-[var(--navy)]">
                Active Archetype:{' '}
                <span className="font-bold text-[var(--emerald-dark)] capitalize">
                  {ARCHETYPE_LABELS[currentArchetype]?.name || currentArchetype}
                </span>
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ARCHETYPE_CARDS.map((card) => {
                const isActive = currentArchetype === card.id
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      if (card.id !== 'custom') {
                        setModuleVisibility(ARCHETYPE_PRESETS[card.id])
                        setSaved(false)
                        setArchetypeFeedback(
                          `Applied ${card.title} preset! Sidebar navigation, morning telemetry cards, and operational terminology adapted to this model.`,
                        )
                      }
                    }}
                    className={`relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      isActive
                        ? 'border-2 border-[var(--emerald)] bg-[var(--emerald-tint)]/40 shadow-xs'
                        : 'border-[var(--line)] bg-white hover:border-[var(--navy)] hover:shadow-xs cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-2xl">{card.emoji}</span>
                        {isActive ? (
                          <span className="rounded-full bg-[var(--emerald)] px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
                            Active
                          </span>
                        ) : (
                          <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--slate)]">
                            {card.subtitle}
                          </span>
                        )}
                      </div>
                      <p className="mt-2.5 text-sm font-bold text-[var(--navy)]">{card.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--slate)]">
                        {card.description}
                      </p>
                    </div>

                    <div className="mt-3 space-y-1 border-t border-[var(--line)]/60 pt-2.5 text-[11px]">
                      <div className="flex items-center gap-1 text-[var(--slate)]">
                        <span className="font-semibold text-[var(--navy)]">Nav:</span>
                        <span className="truncate">{card.navPreview}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[var(--slate)]">
                        <span className="font-semibold text-[var(--navy)]">Dashboard:</span>
                        <span className="truncate">{card.dashboardPreview}</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Categorized Lego Module Bricks */}
          <div className="space-y-6">
            {MODULE_CATEGORIES.map((category) => {
              const meta = CATEGORY_META[category.id] || { emoji: '🧩', title: category.label }
              const categoryModules = MODULE_SETTINGS.filter((m) => category.modules.includes(m.key))
              const activeCount = category.modules.filter((key) => moduleVisibility[key]).length
              const totalCount = category.modules.length

              return (
                <div
                  key={category.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)]/50 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{meta.emoji}</span>
                      <div>
                        <h3 className="text-sm font-bold text-[var(--navy)]">{meta.title}</h3>
                        <p className="text-xs text-[var(--slate)]">{category.description}</p>
                      </div>
                    </div>
                    <span className="rounded-full border border-[var(--line)] bg-white px-2.5 py-0.5 text-xs font-bold text-[var(--navy)] shadow-xs">
                      {activeCount} of {totalCount} active
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {categoryModules.map((item) => {
                      const on = Boolean(moduleVisibility[item.key])
                      const icon = MODULE_ICONS[item.key] || '🧩'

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
                          className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                            on
                              ? 'border-[var(--emerald)] bg-white shadow-xs'
                              : 'border-[var(--line)] bg-white/70 opacity-70 hover:opacity-100 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xl shrink-0">{icon}</span>
                              {/* Tactile Toggle Switch */}
                              <div
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out ${
                                  on ? 'bg-[var(--emerald)]' : 'bg-slate-200'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                                    on ? 'translate-x-4.5' : 'translate-x-1'
                                  }`}
                                />
                              </div>
                            </div>
                            <div className="mt-2.5">
                              <p className="text-sm font-bold text-[var(--navy)]">{item.label}</p>
                              <p className="mt-1 text-xs leading-relaxed text-[var(--slate)]">
                                {item.description}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                            <span className="font-medium text-slate-400 capitalize">
                              {item.category}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-bold ${
                                on
                                  ? 'bg-emerald-50 text-[var(--emerald-dark)]'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {on ? 'Active' : 'Suppressed'}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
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
              ? 'Saved the parts that could be saved. The rest will save once the latest database update is applied.'
              : 'Settings saved.'}
          </p>
        )}
        <Button onClick={save} disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Save settings'}
        </Button>
      </div>

      <div className="mt-10">
        <Section
          title="Account"
          description="Your own sign-in details. These are separate from the school’s settings above and save on their own."
        >
          <AccountSettings email={email} />
        </Section>
      </div>
    </div>
  )
}
