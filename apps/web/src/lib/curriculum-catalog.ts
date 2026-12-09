import { validateCurriculum, safeResourceUrl } from './curriculum'
export type CatalogJurisdiction = {
  code: string
  name: string
  country: string
}
export type CatalogBlock = { title: string; description: string }
export type CatalogSubject = {
  id: number
  name: string
  grade: string
  blocks: CatalogBlock[]
  ready: number
}
export type CurriculumBundle = {
  key: string
  name: string
  plan: ReturnType<typeof validateCurriculum>
  activities: {
    title: string
    instructions: string
    unit_index: number
    goals: string[]
  }[]
  provenance: Record<string, unknown>
}
export const referenceSubjectId = '00000000-0000-4000-8000-000000000001'
export const shareKey = (code: string) => (code.startsWith('GB-') ? code : code.split('-')[0])
export const subjectSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

type ImportedPlan = { id: string; subject_id: string }
type StoredClassAssignment = {
  plan_id?: unknown
  approach?: unknown
  overrides?: unknown
  snapshot?: { subject_id?: unknown }
}

export function mergeClassAssignments(value: unknown, plans: ImportedPlan[]) {
  if (!Array.isArray(value)) throw new Error('Refresh the class before assigning curriculum.')
  const subjectIds = new Set(plans.map((plan) => plan.subject_id))
  const current = (value as StoredClassAssignment[])
    .filter(
      (assignment) =>
        typeof assignment.plan_id === 'string' &&
        (typeof assignment.snapshot?.subject_id !== 'string' ||
          !subjectIds.has(assignment.snapshot.subject_id)),
    )
    .map((assignment) => ({
      plan_id: assignment.plan_id as string,
      approach: ['together', 'individual', 'combination', 'later'].includes(
        String(assignment.approach),
      )
        ? String(assignment.approach)
        : 'together',
      overrides: Array.isArray(assignment.overrides) ? assignment.overrides : [],
    }))
  return [
    ...current,
    ...plans.map((plan) => ({
      plan_id: plan.id,
      approach: 'together',
      overrides: [],
    })),
  ]
}

export function catalogSelection(body: Record<string, unknown>) {
  if (
    typeof body.jurisdiction !== 'string' ||
    !/^(US|CA|AU|GB)-[A-Z0-9]{1,8}$/.test(body.jurisdiction)
  )
    throw new Error('Choose a jurisdiction.')
  if (typeof body.grade !== 'string' || !/^(K|[1-9]|1[0-2])$/.test(body.grade))
    throw new Error('Choose a curriculum level.')
  return { jurisdiction: body.jurisdiction, grade: body.grade }
}
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : []
// Copy educational text only. Never turn image prompts, answer keys, private media
// paths, or generation metadata into student-visible instructions.
export function lessonText(
  lesson: Record<string, unknown> | undefined,
  block: CatalogBlock,
): string {
  if (!lesson)
    return `${block.description}\n\nExplore ${block.title}. Add your teaching instructions and materials before scheduling.`.trim()
  const parts: string[] = []
  if (str(lesson.intro_headline)) parts.push(str(lesson.intro_headline))
  if (str(lesson.intro_body)) parts.push(str(lesson.intro_body))
  for (const section of arr(lesson.sections)) {
    const body: string[] = []
    if (
      section.kind === 'prose' &&
      str(section.body) &&
      str(section.body) !== str(lesson.intro_body)
    )
      body.push(str(section.body))
    if (['interactive', 'questions', 'list'].includes(str(section.kind))) {
      if (str(section.instructions_text)) body.push(str(section.instructions_text))
      for (const item of arr(section.items)) {
        if (str(item.prompt))
          body.push(
            str(item.prompt),
            ...(Array.isArray(item.options)
              ? item.options.filter((x): x is string => typeof x === 'string').map((x) => `• ${x}`)
              : []),
          )
        else if (str(item.term) || str(item.detail))
          body.push([str(item.term), str(item.detail)].filter(Boolean).join(': '))
      }
    }
    if (body.length) parts.push([str(section.label), ...body].filter(Boolean).join('\n'))
  }
  for (const item of [...arr(lesson.real_world), ...arr(lesson.questions)]) {
    if (str(item.prompt))
      parts.push(
        str(item.prompt),
        ...(Array.isArray(item.options)
          ? item.options.filter((x): x is string => typeof x === 'string').map((x) => `• ${x}`)
          : []),
      )
    else if (str(item.title) || str(item.description) || str(item.term) || str(item.detail))
      parts.push(
        [str(item.title) || str(item.term), str(item.description) || str(item.detail)]
          .filter(Boolean)
          .join(': '),
      )
  }
  const result = parts.join('\n\n') || block.description
  if (!result || result.length > 100000)
    throw new Error('This lesson needs a content review before it can be copied.')
  return result
}
export function makeCatalogBundle(
  row: Record<string, unknown>,
  lessons: (Record<string, unknown> | undefined)[],
): CurriculumBundle {
  const blocks = arr(row.learning_blocks).map((b) => ({
    title: str(b.title),
    description: str(b.description),
  }))
  if (!blocks.length || blocks.length > 60)
    throw new Error('This subject needs a curriculum review before it can be copied.')
  const name = str(row.name)
  let url = ''
  try {
    url = safeResourceUrl(str(row.standards_url) || str(row.curriculum_home_url))
  } catch {}
  const plan = validateCurriculum({
    subject_id: referenceSubjectId,
    title: `${name} · ${row.jurisdiction_name} · ${row.grade === 'K' ? 'Kindergarten' : `Grade ${row.grade}`}`,
    source_type: 'existing',
    source_name: `Doodlepad curriculum · ${row.jurisdiction_name}`,
    source_url: url,
    overview: `Curriculum level reference: ${row.grade === 'K' ? 'Kindergarten' : `Grade ${row.grade}`}, ${row.jurisdiction_name}. Adapt the sequence and starting points for your learners.`,
    goals: [],
    units: blocks.map((b) => ({
      title: b.title,
      goals: b.description ? [b.description] : [],
      resources: [],
    })),
  })
  return {
    key: `atlas:${row.id}`,
    name,
    plan,
    activities: blocks.map((b, i) => ({
      title: b.title,
      unit_index: i,
      instructions: lessonText(lessons[i], b),
      goals: b.description ? [b.description] : [],
    })),
    provenance: {
      kind: 'doodlepad_catalog',
      grade_entry_id: row.id,
      jurisdiction: row.jurisdiction_code,
      grade: row.grade,
      lesson_ids: lessons.map((l) => l?.id ?? null),
      copied_at: new Date().toISOString(),
    },
  }
}
export function customBundle(value: unknown, key: string): CurriculumBundle {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Review the curriculum draft first.')
  const b = value as Record<string, unknown>
  const name = str(b.name).replace(/\s+/g, ' ')
  if (!name || name.length > 100) throw new Error('Enter a subject name under 100 characters.')
  const units = arr(b.units)
  if (!units.length || units.length > 60)
    throw new Error('Use between 1 and 60 topics in a custom draft.')
  const plan = validateCurriculum({
    subject_id: referenceSubjectId,
    title: b.title,
    source_type: 'school_created',
    source_name: 'Custom school curriculum',
    source_url: '',
    overview: b.overview,
    goals: b.goals,
    units: units.map((u) => ({
      title: u.title,
      goals: u.goals,
      resources: [],
    })),
  })
  const activities = units.map((u, i) => {
    const instructions = str(u.instructions)
    if (!instructions || instructions.length > 100000)
      throw new Error('Each topic needs lesson instructions under 100,000 characters.')
    return {
      title: plan.units[i].title,
      unit_index: i,
      instructions,
      goals: plan.units[i].goals,
    }
  })
  return {
    key,
    name,
    plan,
    activities,
    provenance: {
      kind: 'school_custom_draft',
      copied_at: new Date().toISOString(),
    },
  }
}
