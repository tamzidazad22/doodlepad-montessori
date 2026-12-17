export type ExternalAudienceTag = 'prospective' | 'grant_donor' | 'community' | 'volunteer' | 'alumni'

export interface ExternalContact {
  id: string
  name: string
  email: string
  tag: ExternalAudienceTag
  created_at: string
}

export interface AudienceGroup {
  id: string
  name: string
  description?: string
  members: string[]
  created_at: string
}

export interface ProgramMember {
  id: string
  programId: string
  familyId: string
  address: string
  familyName: string
  studentName: string
  className: string
}

export function parseTargetGroupIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string') {
      const clean = item.trim()
      if (clean && clean.length <= 100 && !seen.has(clean)) {
        seen.add(clean)
        out.push(clean)
      }
    }
  }
  return out
}

export function parseTargetProgramIds(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const out: string[] = []
    const seen = new Set<string>()
    for (const item of raw) {
      if (typeof item === 'string') {
        const clean = item.trim()
        if (clean && clean.length <= 100 && !seen.has(clean)) {
          seen.add(clean)
          out.push(clean)
        }
      }
    }
    return out
  }
  if (typeof raw === 'string') {
    return parseTargetProgramIds(raw.split(','))
  }
  return []
}

export function parseTargetMemberEmails(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const out: string[] = []
    const seen = new Set<string>()
    for (const item of raw) {
      if (typeof item === 'string') {
        const clean = item.trim().toLowerCase()
        if (clean && clean.includes('@') && !seen.has(clean)) {
          seen.add(clean)
          out.push(clean)
        }
      }
    }
    return out
  }
  if (typeof raw === 'string') {
    return parseTargetMemberEmails(raw.split(','))
  }
  return []
}

export const VALID_AUDIENCE_TAGS: ReadonlyArray<ExternalAudienceTag> = [
  'prospective',
  'grant_donor',
  'community',
  'volunteer',
  'alumni',
]

export const AUDIENCE_TAG_LABELS: Record<ExternalAudienceTag, string> = {
  prospective: 'Prospective & Waitlist',
  grant_donor: 'DEKKO & Grant Donors',
  community: 'Community Supporters',
  volunteer: 'Volunteer Network',
  alumni: 'Alumni Families',
}

export type TargetAudienceKey = 'enrolled' | ExternalAudienceTag

export const TARGET_AUDIENCE_OPTIONS: ReadonlyArray<{
  key: TargetAudienceKey
  label: string
  description: string
}> = [
  { key: 'enrolled', label: 'Active Enrolled Families', description: 'Current families in your school roster' },
  { key: 'prospective', label: 'Prospective Families & Waitlist', description: 'Admissions inquiries & waitlist subscribers' },
  { key: 'grant_donor', label: 'Grant Donors & Sponsors', description: 'DEKKO Foundation & philanthropic partners' },
  { key: 'community', label: 'Community & Friends', description: 'Local supporters & newsletter signups' },
  { key: 'volunteer', label: 'Volunteer Network', description: 'Classroom & event volunteers' },
  { key: 'alumni', label: 'Alumni', description: 'Past families & graduates' },
]

const VALID_TARGET_KEYS = new Set<string>(['enrolled', ...VALID_AUDIENCE_TAGS])

export function parseTargetAudiences(raw: unknown): TargetAudienceKey[] {
  if (!Array.isArray(raw)) return ['enrolled']
  const out: TargetAudienceKey[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string' && VALID_TARGET_KEYS.has(item) && !seen.has(item)) {
      seen.add(item)
      out.push(item as TargetAudienceKey)
    }
  }
  return out.length > 0 ? out : ['enrolled']
}

export function normalizeAudienceTag(raw: unknown): ExternalAudienceTag {
  if (typeof raw !== 'string') return 'community'
  const val = raw.trim().toLowerCase()
  if ((VALID_AUDIENCE_TAGS as readonly string[]).includes(val)) return val as ExternalAudienceTag
  if (val.includes('donor') || val.includes('dekko') || val.includes('grant') || val.includes('sponsor')) return 'grant_donor'
  if (val.includes('prospect') || val.includes('waitlist') || val.includes('inquir')) return 'prospective'
  if (val.includes('volunteer')) return 'volunteer'
  if (val.includes('alumn')) return 'alumni'
  return 'community'
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let c = 0; c < line.length; c++) {
    const char = line[c]
    if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  cells.push(current.trim())
  return cells.map((cell) => cell.replace(/^["']|["']$/g, '').trim())
}

export function parseExternalAudienceCsv(csvContent: string): {
  contacts: ExternalContact[]
  errors: string[]
} {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length === 0) {
    return { contacts: [], errors: ['CSV content is empty.'] }
  }

  const rawHeaders = splitCsvRow(lines[0]).map((h) => h.toLowerCase())
  const emailIndex = rawHeaders.findIndex((h) => h === 'email' || h === 'email address')
  const nameIndex = rawHeaders.findIndex((h) => h === 'name' || h === 'full name')
  const firstNameIndex = rawHeaders.findIndex((h) => h === 'first name' || h === 'firstname')
  const lastNameIndex = rawHeaders.findIndex((h) => h === 'last name' || h === 'lastname')
  const tagIndex = rawHeaders.findIndex((h) => h === 'tag' || h === 'tags' || h === 'segment')

  if (emailIndex === -1 || (nameIndex === -1 && firstNameIndex === -1)) {
    return {
      contacts: [],
      errors: ['CSV must contain "email" (or "Email Address") and "name" (or "First Name") headers. Optional: "tag" or "Tags".'],
    }
  }

  const contacts: ExternalContact[] = []
  const errors: string[] = []
  const now = new Date().toISOString()

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue

    const cells = splitCsvRow(line)
    const rawName =
      nameIndex !== -1
        ? (cells[nameIndex] ?? '').trim()
        : `${cells[firstNameIndex] ?? ''} ${lastNameIndex !== -1 ? (cells[lastNameIndex] ?? '') : ''}`.trim()
    const rawEmail = (cells[emailIndex] ?? '').trim().toLowerCase()
    const rawTag = tagIndex !== -1 ? (cells[tagIndex] ?? '').trim() : ''

    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      errors.push(`Row ${i + 1}: Invalid email address "${rawEmail}".`)
      continue
    }

    const name = rawName || rawEmail.split('@')[0] || 'Subscriber'
    const tag = normalizeAudienceTag(rawTag)

    contacts.push({
      id: `ext-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      email: rawEmail,
      tag,
      created_at: now,
    })
  }

  return { contacts, errors }
}
