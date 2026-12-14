import { PAYMENT_CURRENCIES } from '@/lib/payments'
import { GENERATE_FROM_DAY, GENERATION_DAYS } from '@/lib/recurring-billing'

export const DEFAULT_TIME_ZONE = 'America/Chicago'
export const DEFAULT_CURRENCY = 'USD'
export const NAME_MAX = 120
export const INSTRUCTIONS_MAX = 1000
export const PHONE_MAX = 40
export const ADDRESS_MAX = 300
export const WEBSITE_MAX = 200
export const EMAIL_MAX = 254
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const COMMON_TIME_ZONES = [
  { value: 'America/Chicago', label: 'Central Time (CST/CDT)' },
  { value: 'America/New_York', label: 'Eastern Time (EST/EDT)' },
  { value: 'America/Denver', label: 'Mountain Time (MST/MDT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PST/PDT)' },
  { value: 'America/Anchorage', label: 'Alaska Time (AKST)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HST)' },
  { value: 'America/Phoenix', label: 'Arizona Time (MST no DST)' },
  { value: 'America/Toronto', label: 'Eastern (Toronto)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'UTC', label: 'UTC' },
] as const

export function formatTimeZoneLabel(timeZone?: string | null): string {
  if (!timeZone) return 'Central Time (America/Chicago)'
  const found = COMMON_TIME_ZONES.find((tz) => tz.value === timeZone)
  if (found) return found.label
  return timeZone
}

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function isSupportedCurrency(value: unknown): value is (typeof PAYMENT_CURRENCIES)[number] {
  return typeof value === 'string' && (PAYMENT_CURRENCIES as readonly string[]).includes(value)
}

export type SchoolSettingsInput = {
  name: string
  time_zone: string
  currency: string
  payment_instructions: string | null
  /** Tuition charged per child each month, or null when the school does not bill automatically. */
  monthly_fee: number | null
  /** Whether the school charges recurring tuition. Left out when the form does not send it. */
  recurring_enabled?: boolean
  /** Email families automatically when an invoice is due soon or overdue. */
  invoice_reminders: boolean
  /** From this day of each month, next month's tuition drafts are prepared (1 to 28). */
  invoice_generation_day: number
  contact_email: string | null
  phone: string | null
  address: string | null
  website: string | null
}

/** Public address of the school's logo in storage, or null when it has none. */
export function schoolLogoUrl(path: string | null | undefined, base = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  return path && base ? `${base.replace(/\/+$/, '')}/storage/v1/object/public/school-logos/${path}` : null
}

/** Adds https:// to a bare address like "school.org". Returns null if it is not a web address. */
export function normalizeWebsite(value: string) {
  const text = value.trim()
  if (!text) return ''
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.toString().replace(/\/$/, '') : null
  } catch {
    return null
  }
}

const text0 = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** Checks the settings form. Anything not listed here is ignored, never written. */
export function parseSchoolSettings(
  raw: unknown,
): { ok: true; value: SchoolSettingsInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Send the school settings.' }
  const input = raw as Record<string, unknown>
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return { ok: false, error: 'Enter your school name.' }
  if (name.length > NAME_MAX)
    return { ok: false, error: `Keep the school name under ${NAME_MAX} characters.` }
  if (!isValidTimeZone(input.time_zone)) return { ok: false, error: 'Choose a valid time zone.' }
  if (!isSupportedCurrency(input.currency))
    return { ok: false, error: 'Choose one of the supported currencies.' }
  const instructions =
    typeof input.payment_instructions === 'string' ? input.payment_instructions.trim() : ''
  if (instructions.length > INSTRUCTIONS_MAX)
    return {
      ok: false,
      error: `Keep the payment instructions under ${INSTRUCTIONS_MAX} characters.`,
    }
  const rawFee = typeof input.monthly_fee === 'number' ? String(input.monthly_fee) : text0(input.monthly_fee)
  let monthlyFee: number | null = null
  if (rawFee) {
    monthlyFee = Number(rawFee)
    if (!/^\d+(\.\d{1,2})?$/.test(rawFee) || !(monthlyFee > 0) || monthlyFee >= 1_000_000)
      return { ok: false, error: 'Enter the monthly fee as an amount like 450 or 450.50, or leave it empty.' }
  }
  const rawDay = input.invoice_generation_day
  let generationDay = GENERATE_FROM_DAY
  if (rawDay !== undefined && rawDay !== null && rawDay !== '') {
    generationDay = Number(rawDay)
    if (
      !Number.isInteger(generationDay) ||
      generationDay < GENERATION_DAYS.min ||
      generationDay > GENERATION_DAYS.max
    )
      return {
        ok: false,
        error: `Choose a day of the month from ${GENERATION_DAYS.min} to ${GENERATION_DAYS.max} for preparing invoices.`,
      }
  }
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string).trim() : '')
  const contactEmail = text('contact_email').toLowerCase()
  if (contactEmail && (contactEmail.length > EMAIL_MAX || !EMAIL_PATTERN.test(contactEmail)))
    return { ok: false, error: 'Enter a valid contact email, or leave it empty.' }
  const phone = text('phone')
  if (phone.length > PHONE_MAX)
    return { ok: false, error: `Keep the phone number under ${PHONE_MAX} characters.` }
  const address = text('address')
  if (address.length > ADDRESS_MAX)
    return { ok: false, error: `Keep the address under ${ADDRESS_MAX} characters.` }
  const website = normalizeWebsite(text('website'))
  if (website === null || website.length > WEBSITE_MAX)
    return { ok: false, error: 'Enter a valid website address, like school.org, or leave it empty.' }
  return {
    ok: true,
    value: {
      name,
      time_zone: input.time_zone,
      currency: input.currency,
      payment_instructions: instructions || null,
      monthly_fee: monthlyFee,
      ...(typeof input.recurring_enabled === 'boolean' ? { recurring_enabled: input.recurring_enabled } : {}),
      invoice_reminders: input.invoice_reminders !== false,
      invoice_generation_day: generationDay,
      contact_email: contactEmail || null,
      phone: phone || null,
      address: address || null,
      website: website || null,
    },
  }
}
