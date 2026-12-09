'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, FileText } from 'lucide-react'
import ConsentAgreementModal from '@/components/compliance/ConsentAgreementModal'
import AccountSettings from '@/components/AccountSettings'
import IntegrationsSettings from '@/components/IntegrationsSettings'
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
  detectArchetype,
  isSchoolArchetype,
  preserveSchoolModel,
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

const SCHOOL_MODEL_LABELS: Record<SchoolArchetype, string> = {
  microschool: 'Microschool',
  hybrid_microschool: 'Hybrid Microschool',
  childcare: 'Childcare',
  elementary: 'Elementary',
  custom: 'Custom',
}

const SETTINGS_SECTIONS = [
  { id: 'school', label: 'School' },
  { id: 'payments', label: 'Payments' },
  { id: 'grades', label: 'Grades and admission fees' },
  { id: 'school-model', label: 'School model' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'account', label: 'Account' },
  { id: 'policy-consents', label: 'Policy Consents' },
]

/** Every IANA time zone the browser knows, with the school's current one always included. */
function timeZoneOptions(current: string) {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf
  const all = supported ? supported('timeZone') : []
  return all.includes(current) ? all : [current, ...all]
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="mt-8 scroll-mt-20 first:mt-0">
      <h2 className="text-lg font-bold text-[var(--navy)]">{title}</h2>
      {description && (
        <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--slate)]">{description}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  )
}

type ConsentFamily = {
  id: string
  name: string
  email: string
  children_names: string
  policies_consented_at: string | null
  policies_consented_by: string | null
}

export default function SettingsClient({
  initialSchool,
  email,
  consentFamilies = [],
}: {
  initialSchool: School
  email: string
  consentFamilies?: ConsentFamily[]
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
    preserveSchoolModel(initialSchool?.module_visibility, initialSchool?.module_visibility),
  )
  const currentArchetype = detectArchetype(moduleVisibility)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [showAgreement, setShowAgreement] = useState(false)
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
      <h1 className="text-3xl font-bold text-[var(--navy)]">Settings</h1>
      <nav aria-label="Settings sections" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-b border-[var(--line)] pb-3">
        {SETTINGS_SECTIONS.map(({ id, label }) => (
          <a key={id} href={`#${id}`} className="text-sm font-medium text-[var(--navy)] hover:underline">{label}</a>
        ))}
      </nav>

      <div className="mt-8">
        <Section id="school" title="School">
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
                    Use this device's time zone ({browserZone.replaceAll('_', ' ')})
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
          id="payments"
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
                    Shown on the family's Billing page. Leave empty if you only take online
                    payments.
                  </p>
                </div>
              </CardContent>
            </Card>
            <SchoolPayments />
          </div>
        </Section>

        <Section
          id="grades"
          title="Grades and admission fees"
          description="Families pay a one-time admission fee for each child before the child joins. Set the fee for each grade."
        >
          <SchoolGrades currency={currency} />
        </Section>

        <Section id="school-model" title="School model">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div>
                <label htmlFor="school-model-choice" className={labelClass}>Model</label>
                <select
                  id="school-model-choice"
                  className={`${fieldClass} max-w-64`}
                  value={currentArchetype}
                  onChange={(event) => {
                    const model = event.target.value
                    if (!isSchoolArchetype(model)) return
                    setModuleVisibility((current) => ({
                      ...(model === 'custom' ? current : ARCHETYPE_PRESETS[model]),
                      school_model: model,
                    }))
                    setSaved(false)
                  }}
                  aria-describedby="school-model-hint"
                >
                  {Object.entries(SCHOOL_MODEL_LABELS).map(([model, label]) => (
                    <option key={model} value={model}>{label}</option>
                  ))}
                </select>
                <p id="school-model-hint" className={hintClass}>
                  Choosing a school model loads its default features. Save settings to update the portal.
                </p>
              </div>

              <details className="rounded-lg border border-[var(--line)]">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--navy)]">
                  Customize features
                </summary>
                <div className="space-y-5 border-t border-[var(--line)] p-4">
                  <p className={hintClass}>Feature changes keep your school model and its terminology.</p>
                  {MODULE_CATEGORIES.map((category) => (
                    <fieldset key={category.id}>
                      <legend className="mb-2 text-sm font-semibold text-[var(--navy)]">{category.label}</legend>
                      <div className="space-y-3">
                        {MODULE_SETTINGS.filter((item) => category.modules.includes(item.key)).map((item) => (
                          <div key={item.key} className="flex items-start gap-2">
                            <input
                              id={`school-feature-${item.key}`}
                              type="checkbox"
                              checked={moduleVisibility[item.key]}
                              aria-describedby={`school-feature-hint-${item.key}`}
                              onChange={(event) => {
                                const checked = event.target.checked
                                setModuleVisibility((current) => ({ ...current, [item.key]: checked }))
                                setSaved(false)
                              }}
                              className="mt-0.5 h-4 w-4 accent-[var(--emerald-dark)]"
                            />
                            <div>
                              <label htmlFor={`school-feature-${item.key}`} className={labelClass}>{item.label}</label>
                              <p id={`school-feature-hint-${item.key}`} className={hintClass}>{item.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                  {currentArchetype !== 'custom' && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setModuleVisibility({ ...ARCHETYPE_PRESETS[currentArchetype], school_model: currentArchetype })
                        setSaved(false)
                      }}
                    >
                      Restore model defaults
                    </Button>
                  )}
                </div>
              </details>
            </CardContent>
          </Card>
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
              ? 'Some settings could not be saved.'
              : 'Settings saved.'}
          </p>
        )}
        <Button onClick={save} disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Save settings'}
        </Button>
      </div>

      <div className="mt-10">
        <Section
          id="integrations"
          title="Connected Integrations"
          description="Connect external tools and calendar providers to your Doodlepad workspace."
        >
          <IntegrationsSettings />
        </Section>
      </div>

      <div className="mt-10">
        <Section
          id="account"
          title="Account"
          description="Your own sign-in details. These are separate from the school's settings above and save on their own."
        >
          <AccountSettings email={email} />
        </Section>
      </div>

      <div className="mt-10">
        <Section
          id="policy-consents"
          title="Parent Policy &amp; Privacy Consents"
          description="Track which families have signed the Doodlepad Student Data Privacy Notice."
        >
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setShowAgreement(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)] hover:bg-slate-50"
            >
              <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
              View Consent Agreement
            </button>
          </div>
          {consentFamilies.length === 0 ? (
            <p className="text-sm text-[var(--slate)]">No families found.</p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-[13px] border border-[var(--line)]">
                <table className="w-full text-sm">
                  <thead className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-xs font-bold uppercase tracking-wider text-[var(--slate)]">
                    <tr>
                      <th className="px-4 py-3 text-left">Parent / Family</th>
                      <th className="px-4 py-3 text-left">Children</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-left">Signed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {consentFamilies.map((f) => (
                      <tr key={f.id} className="hover:bg-[var(--bg-soft)]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--navy)]">{f.name}</p>
                          <p className="text-xs text-[var(--slate)]">{f.email}</p>
                        </td>
                        <td className="px-4 py-3 text-[var(--slate)]">{f.children_names || '—'}</td>
                        <td className="px-4 py-3">
                          {f.policies_consented_at ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              Signed &middot;{' '}
                              {new Date(f.policies_consented_at).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-amber-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--slate)]">
                          {f.policies_consented_by === 'system_grandfathered'
                            ? 'Auto-grandfathered'
                            : f.policies_consented_by || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-[var(--slate)]">
                {consentFamilies.filter((f) => f.policies_consented_at).length} of{' '}
                {consentFamilies.length} families have signed.
              </p>
            </>
          )}
        </Section>
      </div>

      <ConsentAgreementModal open={showAgreement} onClose={() => setShowAgreement(false)} />
    </div>
  )
}
