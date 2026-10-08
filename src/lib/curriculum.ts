export type CurriculumSource = 'existing' | 'school_created' | 'blended'
export type CurriculumResource = { title: string; url: string }
export type CurriculumUnit = { title: string; goals: string[]; resources: CurriculumResource[] }
export type Subject = { id: string; name: string }
export type CurriculumDraft = {
  subject_id: string
  title: string
  source_type: CurriculumSource
  source_name: string
  source_url: string
  overview: string
  goals: string[]
  units: CurriculumUnit[]
}
export type CurriculumPlan = CurriculumDraft & { id: string; version: number; updated_at: string }
export const SOURCE_LABELS: Record<CurriculumSource, string> = {
  existing: 'Existing curriculum', school_created: 'School-created', blended: 'Combination',
}
export const isUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Check the form and try again.')
  return value as Record<string, unknown>
}
function text(value: unknown, label: string, max: number, required = false): string {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`)
  const result = value.trim()
  if (required && !result) throw new Error(`${label} is required.`)
  if (result.length > max) throw new Error(`${label} must be ${max} characters or fewer.`)
  return result
}
function list(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error(`${label} must contain at most ${max} items.`)
  return value
}
function goals(value: unknown): string[] {
  return list(value, 'Learning goals', 50).map(v => text(v, 'Learning goal', 1000, true))
}
export function safeResourceUrl(value: unknown, required = false): string {
  const result = text(value, 'Resource link', 2048, required)
  if (!result) return ''
  try {
    const url = new URL(result)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error()
  } catch { throw new Error('Use a complete http or https link without login details.') }
  return result
}
export function validateSubject(value: unknown): { name: string } {
  const body = object(value)
  return { name: text(body.name, 'Subject name', 100, true).replace(/\s+/g, ' ') }
}
export function validateCurriculum(value: unknown): CurriculumDraft {
  const body = object(value)
  if (!isUuid(body.subject_id)) throw new Error('Choose a subject for this curriculum.')
  if (!['existing', 'school_created', 'blended'].includes(String(body.source_type))) throw new Error('Choose a curriculum source.')
  return {
    subject_id: body.subject_id,
    title: text(body.title, 'Curriculum title', 160, true),
    source_type: body.source_type as CurriculumSource,
    source_name: text(body.source_name, 'Source name', 300),
    source_url: safeResourceUrl(body.source_url),
    overview: text(body.overview, 'Overview', 5000),
    goals: goals(body.goals),
    units: list(body.units, 'Units', 60).map(value => {
      const unit = object(value)
      return {
        title: text(unit.title, 'Unit title', 160, true),
        goals: goals(unit.goals),
        resources: list(unit.resources, 'Unit resources', 30).map(value => {
          const resource = object(value)
          return { title: text(resource.title, 'Resource title', 160, true), url: safeResourceUrl(resource.url, true) }
        }),
      }
    }),
  }
}
