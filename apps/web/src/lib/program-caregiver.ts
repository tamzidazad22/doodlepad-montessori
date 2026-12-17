import { normalizeModuleVisibility } from '@/lib/modules'

export const CAREGIVER_RELATIONSHIPS = [
  'Mother',
  'Father',
  'Legal Guardian',
  'Grandparent',
  'Nanny / Authorized Caregiver',
] as const

export type CaregiverRelationship = (typeof CAREGIVER_RELATIONSHIPS)[number]

export function hasCaregiverAttendanceCapability(moduleVisibility: unknown): boolean {
  return Boolean(
    normalizeModuleVisibility(moduleVisibility)['multi_program.caregiver_attendance'],
  )
}

export function requiresCaregiverAttendance(
  programName: string,
  ageBand: string,
  capabilityEnabled: boolean,
): boolean {
  if (!capabilityEnabled) return false

  const name = programName.trim().toLowerCase()
  const ages = ageBand.trim().toLowerCase()
  const isLittleWillows = name.includes('little willows')
  const isToddlerBand = ages.includes('toddler') || /\b1\s*(?:-|–|—|to)\s*3\b/.test(ages)

  return isLittleWillows || isToddlerBand
}

export function isCaregiverRelationship(value: unknown): value is CaregiverRelationship {
  return (
    typeof value === 'string' &&
    CAREGIVER_RELATIONSHIPS.includes(value as CaregiverRelationship)
  )
}
