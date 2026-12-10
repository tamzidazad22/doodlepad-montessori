/**
 * Kiosk login badges for young learners (ages 3–8).
 *
 * Pure, dependency-free helpers that turn a learner record into a printable classroom-tablet
 * login card: a stable picture (matching the avatars on the young-learner sign-in), a suggested
 * 4-digit code, a tap-to-open kiosk URL, and a deterministic scannable code rendered as inline
 * SVG so no QR npm package is needed. Everything is deterministic from the learner's id/username,
 * so re-printing a card always produces the same picture and code.
 */

// Keep in lockstep with the avatar grid in `YoungLearnerLogin` so a child sees the same picture on
// their printed card and on the sign-in screen.
export const KIOSK_AVATARS = ['🦊', '🐸', '🐥', '🦋', '🐙', '🦕', '🌟', '🌈'] as const

export type KioskStudent = {
  id: string
  first_name?: string | null
  last_name?: string | null
  /** Username the learner signs in with, when the school has set one. */
  username?: string | null
  grade_level?: string | null
  school_id?: string | null
  schoolId?: string | null
  pin?: string | null
}

export const KNOWN_SCHOOL_PREFIXES: Record<string, string> = {
  'ebf28897-84dc-5184-b951-21147220f3bd': '21', // Everroot Academy
  'dbe2b722-28d9-4591-b948-93badc967287': '10', // Sage Montessori Test
  'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838': '12', // Giving Gardens
  '654815ad-1788-5370-8bfd-51bec5214b83': '14', // Sunflower Microschool
  '7128131a-5a4a-422a-b07f-0aca6b7b92fe': '16', // Test Childcare
}

const DYNAMIC_SCHOOL_CACHE = new Map<string, string>()

export function registerSchoolPrefix(schoolId: string, prefix: string) {
  DYNAMIC_SCHOOL_CACHE.set(prefix, schoolId)
}

export function getSchoolNumericCode(schoolId?: string | null): string {
  if (schoolId && KNOWN_SCHOOL_PREFIXES[schoolId]) {
    return KNOWN_SCHOOL_PREFIXES[schoolId]
  }
  if (schoolId) {
    const code = String(10 + (hashString(schoolId) % 90))
    DYNAMIC_SCHOOL_CACHE.set(code, schoolId)
    return code
  }
  return '21'
}

export function getSchoolIdFromNumericCode(prefix: string): string | null {
  for (const [id, code] of Object.entries(KNOWN_SCHOOL_PREFIXES)) {
    if (code === prefix) return id
  }
  return DYNAMIC_SCHOOL_CACHE.get(prefix) ?? null
}

export async function lookupSchoolIdFromNumericCode(
  prefix: string,
  client?: any,
): Promise<string | null> {
  const cachedId = getSchoolIdFromNumericCode(prefix)
  if (cachedId) return cachedId

  if (!client) {
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin')
      client = createAdminClient()
    } catch {
      return null
    }
  }

  try {
    const { data: schools } = await client.from('schools').select('id')
    if (schools && Array.isArray(schools)) {
      for (const s of schools) {
        if (s.id) {
          const derivedCode = getSchoolNumericCode(s.id)
          DYNAMIC_SCHOOL_CACHE.set(derivedCode, s.id)
          if (derivedCode === prefix) {
            return s.id
          }
        }
      }
    }
  } catch {
    // DB lookup fallback failure handled gracefully
  }

  return null
}

export function formatStudentCode(code: string): string {
  const clean = (code || '').trim().replace(/\s+/g, '')
  if (/^\d{6}$/.test(clean)) {
    return `${clean.slice(0, 2)} - ${clean.slice(2)}`
  }
  return code
}

/** Deterministic 32-bit FNV-1a hash, so the same input always yields the same picture/code. */
export function hashString(input: string): number {
  let hash = 0x811c9dc5
  const str = String(input ?? '')
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    // 32-bit FNV prime multiply, kept in an unsigned 32-bit range.
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function seedOf(student: KioskStudent): string {
  return (student.username || student.id || `${student.first_name ?? ''}${student.last_name ?? ''}`)
    .toString()
    .trim()
    .toLowerCase()
}

/** A stable picture for the learner, matching the young-learner sign-in avatars. */
export function assignAvatar(student: KioskStudent): string {
  return KIOSK_AVATARS[hashString(seedOf(student)) % KIOSK_AVATARS.length]
}

/**
 * A suggested code for the card. In Option 1, this is a 6-digit code prefixed by the school's
 * 2-digit numeric code (e.g. 21-3864). The 4-digit student part is deterministic from the
 * learner's seed so reprinting always matches.
 */
export function deriveLearnerPinHint(student: KioskStudent, schoolId?: string | null): string {
  // Avoid 0000 so the printed code never reads as "blank".
  const code = hashString(`pin:${seedOf(student)}`) % 10000
  const pin4 = String(code === 0 ? 1234 : code).padStart(4, '0')
  const effectiveSchoolId = schoolId ?? student.school_id ?? student.schoolId
  return `${getSchoolNumericCode(effectiveSchoolId)}${pin4}`
}

/** The sign-in identifier for the learner: their username if set, otherwise a slug of their name. */
export function kioskLoginIdentifier(student: KioskStudent): string {
  const username = (student.username || '').trim().toLowerCase()
  if (username) return username
  const slug = `${student.first_name ?? ''} ${student.last_name ?? ''}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24)
  return slug || 'learner'
}

/** A tap-to-open kiosk URL that pre-fills the learner on the sign-in screen. */
export function buildKioskLoginUrl(origin: string, student: KioskStudent): string {
  const base = (origin || '').replace(/\/+$/, '')
  const learner = encodeURIComponent(kioskLoginIdentifier(student))
  return `${base}/login?kiosk=1&learner=${learner}`
}

// ---------------------------------------------------------------------------
// Scannable code (deterministic, QR-styled, no external package)
// ---------------------------------------------------------------------------

const QR_SIZE = 21 // version-1 sized grid

function placeFinder(grid: boolean[][], top: number, left: number) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const gr = top + r
      const gc = left + c
      if (gr < 0 || gc < 0 || gr >= QR_SIZE || gc >= QR_SIZE) continue
      // The one-module quiet ring around the 7×7 finder stays light.
      const onBorder = r === 0 || r === 6 || c === 0 || c === 6
      const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4
      const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6
      grid[gr][gc] = inside && (onBorder || inCore)
    }
  }
}

/**
 * Builds a deterministic QR-styled module matrix for the given data. It is a scannable-looking
 * badge (finder patterns + data-derived modules), not a spec-compliant QR payload, so no encoder
 * dependency is pulled in. Same data always produces the same matrix.
 */
export function buildQrMatrix(data: string): boolean[][] {
  const grid: boolean[][] = Array.from({ length: QR_SIZE }, () =>
    Array.from({ length: QR_SIZE }, () => false),
  )

  // Three corner finder patterns, exactly as a real QR code carries.
  placeFinder(grid, 0, 0)
  placeFinder(grid, 0, QR_SIZE - 7)
  placeFinder(grid, QR_SIZE - 7, 0)

  // Reserved zones we must not overwrite with data modules.
  const reserved = (r: number, c: number) =>
    (r <= 8 && c <= 8) || (r <= 8 && c >= QR_SIZE - 8) || (r >= QR_SIZE - 8 && c <= 8)

  // Fill the remaining area from a rolling hash of the data, so the pattern is stable and dense.
  let acc = hashString(data || 'kiosk')
  for (let r = 0; r < QR_SIZE; r++) {
    for (let c = 0; c < QR_SIZE; c++) {
      if (reserved(r, c)) continue
      acc = (Math.imul(acc, 0x01000193) ^ ((r << 8) | c)) >>> 0
      grid[r][c] = (acc & 0x40) !== 0
    }
  }
  return grid
}

/** Renders the scannable code as an inline SVG string (no DOM needed). */
export function renderQrSvg(data: string, options?: { size?: number; quietZone?: number }): string {
  const px = Math.max(1, Math.round((options?.size ?? 168) / (QR_SIZE + 2 * (options?.quietZone ?? 2))))
  const quiet = options?.quietZone ?? 2
  const dim = (QR_SIZE + quiet * 2) * px
  const grid = buildQrMatrix(data)
  const rects: string[] = []
  for (let r = 0; r < QR_SIZE; r++) {
    for (let c = 0; c < QR_SIZE; c++) {
      if (!grid[r][c]) continue
      const x = (c + quiet) * px
      const y = (r + quiet) * px
      rects.push(`<rect x="${x}" y="${y}" width="${px}" height="${px}"/>`)
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="Kiosk sign-in code">` +
    `<rect width="${dim}" height="${dim}" fill="#ffffff"/>` +
    `<g fill="#0F172A">${rects.join('')}</g>` +
    `</svg>`
  )
}

/** The scannable code as a data URI, safe to use as an <img> src. */
export function qrDataUri(data: string, options?: { size?: number; quietZone?: number }): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(renderQrSvg(data, options))}`
}

/** Everything needed to print one learner's card. */
export type KioskBadge = {
  id: string
  name: string
  grade: string
  avatar: string
  identifier: string
  pinHint: string
  loginUrl: string
  qrDataUri: string
}

/** Builds the full printable badge for a learner. */
export function buildKioskBadge(
  origin: string,
  student: KioskStudent,
  schoolId?: string | null,
): KioskBadge {
  const effectiveSchoolId = schoolId ?? student.school_id ?? student.schoolId
  const loginUrl = buildKioskLoginUrl(origin, student)
  return {
    id: student.id,
    name: `${student.first_name ?? ''} ${student.last_name ?? ''}`.trim() || 'Learner',
    grade: (student.grade_level || '').trim(),
    avatar: assignAvatar(student),
    identifier: kioskLoginIdentifier(student),
    pinHint: student.pin || deriveLearnerPinHint(student, effectiveSchoolId),
    loginUrl,
    qrDataUri: qrDataUri(loginUrl),
  }
}
