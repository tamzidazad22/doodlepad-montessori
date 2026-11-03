// Students without an email address sign in with a username. Supabase Auth needs an email, so each
// username maps to a private address that never receives mail. Safe to import in the browser.
export const STUDENT_LOGIN_DOMAIN = 'students.doodlepad.invalid'

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/

export function normalizeUsername(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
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

export function suggestUsername(firstName: string, random: () => number = Math.random) {
  const base =
    firstName
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 16) || 'student'
  return `${base}${Math.floor(100 + random() * 900)}`
}
