// Hidden per-child kiosk PIN accounts (`student_accounts`). Children do not sign in to Doodlepad;
// these records only back the printed kiosk badges (username + PIN). Each record is paired with a
// private auth identity on a domain that never receives mail. Safe to import in the browser.
//
// The domain and the stored `student` role below are existing data and must not change, or the
// records already provisioned for schools would stop matching.
export const KIOSK_PIN_ACCOUNT_DOMAIN = 'students.doodlepad.invalid'

/** Role stored in `app_metadata` of kiosk PIN identities. Not a supported sign-in role. */
export const KIOSK_PIN_ACCOUNT_ROLE = 'student'

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/

export function normalizeUsername(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '') : ''
}

export function isValidUsername(value: string) {
  return USERNAME_PATTERN.test(value)
}

export function usernameToEmail(username: string) {
  return `${normalizeUsername(username)}@${KIOSK_PIN_ACCOUNT_DOMAIN}`
}

export function isKioskPinAccountEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith(`@${KIOSK_PIN_ACCOUNT_DOMAIN}`))
}

/** A kiosk secret is either a 4- to 6-digit code or a password of at least 8 characters. */
export function isValidStudentSecret(password: string) {
  return /^\d{4,6}$/.test(password) || password.length >= 8
}

export function suggestUsername(firstName: string, random: () => number = Math.random) {
  const base =
    firstName
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 16) || 'student'
  return `${base}${Math.floor(100 + random() * 900)}`
}

/**
 * Supabase Auth enforces a 6-character minimum for user passwords. For 4- to 6-digit PINs,
 * we expand them with a 'pin:' prefix (8–10 chars) so it satisfies Supabase Auth without leaking.
 */
export function studentSecretToPassword(secret: string): string {
  const trimmed = secret.trim()
  return /^\d{4,6}$/.test(trimmed) ? `pin:${trimmed}` : trimmed
}
