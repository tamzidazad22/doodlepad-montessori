import { PAYMENT_CURRENCIES } from '@/lib/payments'

export const DEFAULT_TIME_ZONE = 'America/Toronto'
export const DEFAULT_CURRENCY = 'USD'
export const NAME_MAX = 120
export const INSTRUCTIONS_MAX = 1000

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
}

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
  return {
    ok: true,
    value: {
      name,
      time_zone: input.time_zone,
      currency: input.currency,
      payment_instructions: instructions || null,
    },
  }
}
