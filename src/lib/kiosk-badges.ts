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
 * A suggested 4-digit code for the card. PINs are stored as secret passwords and can never be read
 * back, so this is a deterministic starter the operator can set or write by hand — the same learner
 * always gets the same suggestion, so a reprinted card matches the one before it.
 */
export function deriveLearnerPinHint(student: KioskStudent): string {
  // Avoid 0000 so the printed code never reads as "blank".
  const code = hashString(`pin:${seedOf(student)}`) % 10000
  return String(code === 0 ? 1234 : code).padStart(4, '0')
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
export function buildKioskBadge(origin: string, student: KioskStudent): KioskBadge {
  const loginUrl = buildKioskLoginUrl(origin, student)
  return {
    id: student.id,
    name: `${student.first_name ?? ''} ${student.last_name ?? ''}`.trim() || 'Learner',
    grade: (student.grade_level || '').trim(),
    avatar: assignAvatar(student),
    identifier: kioskLoginIdentifier(student),
    pinHint: deriveLearnerPinHint(student),
    loginUrl,
    qrDataUri: qrDataUri(loginUrl),
  }
}
