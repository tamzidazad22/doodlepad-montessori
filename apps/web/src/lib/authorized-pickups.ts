// Pure domain logic for family-managed authorized pickups.
// Dependency-free so it can be loaded directly in unit tests and reused on both
// the server (API routes) and the client (parent + door-tablet screens).

export type PickupRelationship =
  | 'grandparent'
  | 'babysitter_nanny'
  | 'aunt_uncle'
  | 'carpool_parent'
  | 'family_friend'
  | 'sibling_adult'
  | 'other'

export interface AuthorizedPickup {
  id: string
  school_id: string
  family_id: string
  student_ids: string[]
  name: string
  relationship: PickupRelationship
  phone: string
  photo_url?: string | null
  notes: string
  is_emergency_contact: boolean
  created_at?: string
  updated_at?: string
}

/** Human labels for each relationship, in display order. */
export const PICKUP_RELATIONSHIPS: Record<PickupRelationship, string> = {
  grandparent: 'Grandparent',
  babysitter_nanny: 'Babysitter / Nanny',
  aunt_uncle: 'Aunt / Uncle',
  carpool_parent: 'Carpool Parent',
  family_friend: 'Family Friend',
  sibling_adult: 'Sibling (Adult)',
  other: 'Other',
}

export const PICKUP_RELATIONSHIP_VALUES: PickupRelationship[] = [
  'grandparent',
  'babysitter_nanny',
  'aunt_uncle',
  'carpool_parent',
  'family_friend',
  'sibling_adult',
  'other',
]

export function pickupRelationshipLabel(relationship: string): string {
  return PICKUP_RELATIONSHIPS[relationship as PickupRelationship] ?? PICKUP_RELATIONSHIPS.other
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
 * Exports authorized pickups as a CSV string for a school office roster. When a `studentsMap`
 * (student id -> display name) is supplied, each pickup's linked children are listed by name.
 */
export function exportAuthorizedPickupsCsv(
  pickups: AuthorizedPickup[],
  studentsMap?: Map<string, string>,
): string {
  const header = [
    'Name',
    'Relationship',
    'Phone',
    'Linked Students',
    'Emergency Contact',
    'Notes',
  ]
  const rows = [header.map(csvField).join(',')]

  for (const pickup of pickups || []) {
    const students = (pickup.student_ids || [])
      .map((id) => (studentsMap ? studentsMap.get(id) || id : id))
      .join('; ')
    rows.push(
      [
        csvField(pickup.name),
        csvField(pickupRelationshipLabel(pickup.relationship)),
        csvField(pickup.phone),
        csvField(students),
        csvField(pickup.is_emergency_contact ? 'Yes' : 'No'),
        csvField(pickup.notes),
      ].join(','),
    )
  }

  return rows.join('\n')
}

export type PickupValidationResult =
  | { valid: true; value: Omit<AuthorizedPickup, 'id'> & { id?: string }; errors?: undefined }
  | { valid: false; errors: string[]; value?: undefined }

/** Validates and normalises a raw authorized-pickup payload before it is written. */
export function validatePickupPayload(raw: unknown): PickupValidationResult {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Payload must be a valid JSON object.'] }
  }
  const data = raw as Record<string, any>

  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!name) errors.push('name is required.')
  else if (name.length > 200) errors.push('name cannot exceed 200 characters.')

  let relationship = (data.relationship || 'other') as PickupRelationship
  if (!PICKUP_RELATIONSHIP_VALUES.includes(relationship)) relationship = 'other'

  const phone = typeof data.phone === 'string' ? data.phone.trim().slice(0, 50) : ''

  let studentIds: string[] = []
  if (Array.isArray(data.student_ids)) {
    studentIds = data.student_ids
      .filter((id: unknown) => typeof id === 'string' && id.trim().length > 0)
      .map((id: string) => id.trim())
  }

  if (errors.length > 0) return { valid: false, errors }

  const value: Omit<AuthorizedPickup, 'id'> & { id?: string } = {
    school_id: typeof data.school_id === 'string' ? data.school_id.trim() : '',
    family_id: typeof data.family_id === 'string' ? data.family_id.trim() : '',
    student_ids: studentIds,
    name,
    relationship,
    phone,
    photo_url:
      typeof data.photo_url === 'string' && data.photo_url.trim()
        ? data.photo_url.trim()
        : null,
    notes: typeof data.notes === 'string' ? data.notes.trim().slice(0, 2000) : '',
    is_emergency_contact: Boolean(data.is_emergency_contact),
  }
  if (typeof data.id === 'string' && data.id.trim()) value.id = data.id.trim()
  return { valid: true, value }
}

// ---------------------------------------------------------------------------
// In-memory fallback store — used when the authorized_pickups table has not
// been migrated yet so server code degrades gracefully instead of crashing.
// ---------------------------------------------------------------------------
const inMemoryPickups: AuthorizedPickup[] = []

export interface InMemoryPickupFilter {
  schoolId?: string | null
  familyId?: string | null
  familyIds?: string[] | null
}

export function getInMemoryPickups(filter: InMemoryPickupFilter = {}): AuthorizedPickup[] {
  return inMemoryPickups.filter((p) => {
    if (filter.schoolId && p.school_id && p.school_id !== filter.schoolId) return false
    if (filter.familyId && p.family_id !== filter.familyId) return false
    if (filter.familyIds && !filter.familyIds.includes(p.family_id)) return false
    return true
  })
}

export function saveInMemoryPickup(pickup: AuthorizedPickup): AuthorizedPickup {
  const idx = inMemoryPickups.findIndex((p) => p.id === pickup.id)
  if (idx === -1) inMemoryPickups.unshift(pickup)
  else inMemoryPickups[idx] = pickup
  return pickup
}

export function deleteInMemoryPickup(id: string): boolean {
  const idx = inMemoryPickups.findIndex((p) => p.id === id)
  if (idx === -1) return false
  inMemoryPickups.splice(idx, 1)
  return true
}

/** Test-only helper to reset the in-memory store between cases. */
export function __clearInMemoryPickups(): void {
  inMemoryPickups.length = 0
}
