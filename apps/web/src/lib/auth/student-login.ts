// Students without an email address sign in with a username. Supabase Auth needs an email, so each
// username maps to a private address that never receives mail. Safe to import in the browser.
export const STUDENT_LOGIN_DOMAIN = 'students.doodlepad.invalid'

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/

export function normalizeUsername(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '') : ''
}

export function isValidUsername(value: string) {
  return USERNAME_PATTERN.test(value)
}

export function usernameToEmail(username: string) {
  return `${normalizeUsername(username)}@${STUDENT_LOGIN_DOMAIN}`
}

/** The login form takes an email or a username; usernames never contain "@". */
export function loginIdentifierToEmail(identifier: string) {
  const value = identifier.trim()
  return value.includes('@') ? value : usernameToEmail(value)
}

export function isStudentLoginEmail(email: string | null | undefined) {
  return Boolean(email?.toLowerCase().endsWith(`@${STUDENT_LOGIN_DOMAIN}`))
}

/**
 * A student secret is either a 4- to 6-digit classroom code (for tablet sign-in) or a password of at
 * least 8 characters. Shared by the login route and the young-learner kiosk so both agree.
 */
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
 * Supabase Auth enforces a 6-character minimum for user passwords. For 4- to 6-digit student PINs,
 * we expand them with a 'pin:' prefix (8–10 chars) so it satisfies Supabase Auth without leaking.
 */
export function studentSecretToPassword(secret: string): string {
  const trimmed = secret.trim()
  return /^\d{4,6}$/.test(trimmed) ? `pin:${trimmed}` : trimmed
}
