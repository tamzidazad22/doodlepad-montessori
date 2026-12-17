export type ExternalAudienceTag = 'grant_donor' | 'community' | 'volunteer' | 'alumni'

export interface ExternalContact {
  id: string
  name: string
  email: string
  tag: ExternalAudienceTag
}

export const VALID_AUDIENCE_TAGS: ReadonlyArray<ExternalAudienceTag> = [
  'grant_donor',
  'community',
  'volunteer',
  'alumni',
]

export const AUDIENCE_TAG_LABELS: Record<ExternalAudienceTag, string> = {
  grant_donor: 'DEKKO & Grant Donors',
  community: 'Community Supporters',
  volunteer: 'Volunteer Network',
  alumni: 'Alumni Families',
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

  const headerLine = lines[0]
  const rawHeaders = headerLine.split(',').map((h) => h.replace(/["']/g, '').trim().toLowerCase())
  const nameIndex = rawHeaders.indexOf('name')
  const emailIndex = rawHeaders.indexOf('email')
  const tagIndex = rawHeaders.indexOf('tag')

  if (nameIndex === -1 || emailIndex === -1) {
    return {
      contacts: [],
      errors: ['CSV must contain at least "name" and "email" headers. Optional header: "tag".'],
    }
  }

  const contacts: ExternalContact[] = []
  const errors: string[] = []

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue

    const cells: string[] = []
    let current = ''
    let inQuotes = false
    for (let c = 0; c < line.length; c++) {
      const char = line[c]
      if (char === '"' || char === "'") {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        cells.push(current.trim())
        current = ''
      } else {
        current += char
      }
    }
    cells.push(current.trim())

    const rawName = (cells[nameIndex] ?? '').replace(/^["']|["']$/g, '').trim()
    const rawEmail = (cells[emailIndex] ?? '').replace(/^["']|["']$/g, '').trim().toLowerCase()
    const rawTag = tagIndex !== -1 ? (cells[tagIndex] ?? '').replace(/^["']|["']$/g, '').trim().toLowerCase() : ''

    if (!rawName) {
      errors.push(`Row ${i + 1}: Missing contact name.`)
      continue
    }
    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      errors.push(`Row ${i + 1}: Invalid email address "${rawEmail}".`)
      continue
    }

    let tag: ExternalAudienceTag = 'community'
    if (rawTag && (VALID_AUDIENCE_TAGS as readonly string[]).includes(rawTag)) {
      tag = rawTag as ExternalAudienceTag
    } else if (rawTag) {
      tag = 'community'
    }

    contacts.push({
      id: `ext-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: rawName,
      email: rawEmail,
      tag,
    })
  }

  return { contacts, errors }
}
