// Pure domain logic for audience tagging of directory contacts (families and
// non-family contacts such as prospects, alumni, donors and partners).
// Dependency-free so it can be loaded directly in unit tests and reused on both
// the server (loaders / API routes) and the client (families directory screen).

export type AudienceTag =
  | 'current_family'
  | 'prospective'
  | 'alumni'
  | 'grant_donor'
  | 'community_partner'

/** Human labels for each audience tag, in display order. */
export const AUDIENCE_TAGS: Record<AudienceTag, string> = {
  current_family: 'Current Family',
  prospective: 'Prospective',
  alumni: 'Alumni',
  grant_donor: 'Grant / Donor',
  community_partner: 'Community Partner',
}

export const AUDIENCE_TAG_VALUES: AudienceTag[] = [
  'current_family',
  'prospective',
  'alumni',
  'grant_donor',
  'community_partner',
]

/** The audience a contact falls into when none has been set yet. */
export const DEFAULT_AUDIENCE: AudienceTag = 'current_family'

/** Human label for an audience value, falling back to the default (Current Family). */
export function audienceLabel(value: string | null | undefined): string {
  return AUDIENCE_TAGS[value as AudienceTag] ?? AUDIENCE_TAGS[DEFAULT_AUDIENCE]
}

/** A contact as far as audience tagging + CSV export are concerned. */
export interface AudienceContact {
  name?: string | null
  email?: string | null
  phone?: string | null
  audience?: string | null
}

/**
 * Filters contacts by audience tag. A null/undefined tag or the sentinel `'all'`
 * returns every contact. Contacts with no audience set are treated as the default
 * (Current Family) so they appear under that tag.
 */
export function filterByAudience<T extends { audience?: string | null }>(
  contacts: T[],
  tag: string | null | undefined,
): T[] {
  const list = contacts || []
  if (!tag || tag === 'all') return list
  return list.filter((c) => (c.audience || DEFAULT_AUDIENCE) === tag)
}

/** Quote a single CSV field, escaping embedded quotes and wrapping when needed. */
function csvField(value: unknown): string {
  const str = value == null ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Exports directory contacts as a CSV string, optionally filtered by audience tag.
 * Emits a header plus one row per contact (name, email, phone, audience label),
 * using the same quoting convention as `exportAuthorizedPickupsCsv`.
 */
export function exportContactsCsv(contacts: AudienceContact[], tag?: string | null): string {
  const header = ['Name', 'Email', 'Phone', 'Audience']
  const rows = [header.map(csvField).join(',')]
  for (const c of filterByAudience(contacts || [], tag ?? null)) {
    rows.push(
      [
        csvField(c.name),
        csvField(c.email),
        csvField(c.phone),
        csvField(audienceLabel(c.audience)),
      ].join(','),
    )
  }
  return rows.join('\n')
}
