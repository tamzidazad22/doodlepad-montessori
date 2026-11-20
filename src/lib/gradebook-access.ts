import { MAX_SKILL_NAME_LENGTH, gradebookEnabled, validateScoreInput, type ScoreInput } from '@/lib/gradebook'
import type { ModuleVisibility } from '@/lib/modules'

// Pure request rules for the gradebook API (GB-2). Kept free of Next and Supabase imports so the
// route handlers stay thin and every decision here is unit tested.

export type GradebookClass = { id: string; name?: string; student_ids?: string[] | null }
export type GradebookContext<K extends GradebookClass = GradebookClass> = {
  role: string
  moduleVisibility: Partial<ModuleVisibility> | null | undefined
  /** Operator: every class in the school. Teacher: only the classes they guide. */
  classes: readonly K[]
}
export type Denied = { ok: false; status: number; error: string }
export type ClassAccess<K extends GradebookClass = GradebookClass> = { ok: true; klass: K } | Denied

const GRADEBOOK_ROLES = ['operator', 'teacher_guide']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

/** Role and module gate shared by every gradebook route and page. */
export function authorizeGradebookAccess(ctx: Pick<GradebookContext, 'role' | 'moduleVisibility'>): { ok: true } | Denied {
  if (!GRADEBOOK_ROLES.includes(ctx.role))
    return { ok: false, status: 403, error: 'Only school leaders and the teachers of a class can use the gradebook.' }
  if (!gradebookEnabled(ctx.moduleVisibility))
    return { ok: false, status: 403, error: 'The gradebook is not turned on for your school.' }
  return { ok: true }
}

/** Gate plus class check. A teacher only ever sees classes they guide. */
export function authorizeGradebookClass<K extends GradebookClass>(ctx: GradebookContext<K>, classId: unknown): ClassAccess<K> {
  const gate = authorizeGradebookAccess(ctx)
  if (!gate.ok) return gate
  if (!isId(classId)) return { ok: false, status: 400, error: 'Choose a class.' }
  const klass = ctx.classes.find((c) => c.id === classId)
  if (!klass)
    return ctx.role === 'teacher_guide'
      ? { ok: false, status: 403, error: 'You can only use the gradebook for classes you guide.' }
      : { ok: false, status: 404, error: 'That class could not be found.' }
  return { ok: true, klass }
}

export type ParsedScoreRequest =
  | {
      ok: true
      value: {
        classId: string
        studentId: string
        skillId: string
        version: number
        input: ScoreInput
      }
    }
  | Denied

const bad = (error: string, status = 422): Denied => ({ ok: false, status, error })
const asObject = (body: unknown) =>
  (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>

/**
 * Validates a score request body. A school_id in the body is ignored on purpose: the school always
 * comes from the signed-in user. The student must be on the class roster.
 */
export function parseScoreRequest(body: unknown, klass: GradebookClass): ParsedScoreRequest {
  const b = asObject(body)
  if (!isId(b.studentId)) return bad('Choose a student.')
  if (!isId(b.skillId)) return bad('Choose a skill.')
  if (!(klass.student_ids ?? []).includes(b.studentId)) return bad('That student is not in this class.')
  const checked = validateScoreInput({ level: b.level, note: b.note, evidence: b.evidence, attempt: b.attempt })
  if (!checked.ok) return bad(checked.errors[0])
  let version = 0
  if (checked.value.attempt !== undefined) {
    if (typeof b.version !== 'number' || !Number.isInteger(b.version) || b.version < 1)
      return bad('Refresh the page before editing this attempt.', 409)
    version = b.version
  }
  const input: ScoreInput = { level: checked.value.level, note: checked.value.note, evidence: checked.value.evidence }
  if (checked.value.attempt !== undefined) input.attempt = checked.value.attempt
  return { ok: true, value: { classId: klass.id, studentId: b.studentId, skillId: b.skillId, version, input } }
}

export type ParsedSkillRequest =
  | { ok: true; value: { name: string; subject: string; description: string } }
  | Denied

export function parseSkillRequest(body: unknown): ParsedSkillRequest {
  const b = asObject(body)
  const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
  const name = text(b.name)
  if (!name || name.length > MAX_SKILL_NAME_LENGTH)
    return bad(`Skill names need 1 to ${MAX_SKILL_NAME_LENGTH} characters.`)
  const subject = text(b.subject)
  if (subject.length > 80) return bad('Subjects can be up to 80 characters.')
  const description = typeof b.description === 'string' ? b.description.trim() : ''
  if (description.length > 1000) return bad('Descriptions can be up to 1000 characters.')
  return { ok: true, value: { name, subject, description } }
}

/** A teacher may only change skills that belong to a class they guide; school-wide skills are operator-only. */
export function canManageSkill(
  ctx: GradebookContext,
  skill: { class_id: string | null },
): { ok: true } | Denied {
  const gate = authorizeGradebookAccess(ctx)
  if (!gate.ok) return gate
  if (skill.class_id === null)
    return ctx.role === 'operator'
      ? { ok: true }
      : { ok: false, status: 403, error: 'Only school leaders can change school-wide skills.' }
  const access = authorizeGradebookClass(ctx, skill.class_id)
  return access.ok ? { ok: true } : access
}

// ---- Evidence (GB-4) -------------------------------------------------------------------------

/** GET /api/gradebook/evidence-options: gate, class, and the student must be on that class roster. */
export function authorizeEvidenceOptions<K extends GradebookClass>(
  ctx: GradebookContext<K>,
  classId: unknown,
  studentId: unknown,
): { ok: true; klass: K; studentId: string } | Denied {
  const access = authorizeGradebookClass(ctx, classId)
  if (!access.ok) return access
  if (!isId(studentId)) return bad('Choose a student.', 400)
  if (!(access.klass.student_ids ?? []).includes(studentId)) return bad('That student is not in this class.')
  return { ok: true, klass: access.klass, studentId }
}

export type EvidenceScoreRef = {
  school_id: string
  student_id: string
  class_id: string
  evidence: unknown
}
export type EvidenceViewer = {
  role: string
  /** Operator: every class in the school. Teacher: classes they guide. Others: unused. */
  classIds: readonly string[]
  /** Student: their own id. Parent: their linked, admitted children. Others: unused. */
  studentIds: readonly string[]
  schoolIds: readonly string[]
}

/**
 * May this viewer open `file` because it is attached as evidence on one of `scores`? Only a score
 * the file is attached to counts, in the file's own school: the operator or teacher of that score's
 * class, the student the score belongs to, or a parent linked to that student. Grants nothing else.
 */
export function canAccessEvidenceFile(
  viewer: EvidenceViewer,
  file: { id: string; school_id: string },
  scores: readonly EvidenceScoreRef[],
): boolean {
  if (!viewer.schoolIds.includes(file.school_id)) return false
  return scores.some((s) => {
    if (s.school_id !== file.school_id) return false
    if (!Array.isArray(s.evidence) || !s.evidence.some((e) => e && (e as { file_id?: unknown }).file_id === file.id)) return false
    if (viewer.role === 'operator') return true
    if (viewer.role === 'teacher_guide') return viewer.classIds.includes(s.class_id)
    if (viewer.role === 'student' || viewer.role === 'parent') return viewer.studentIds.includes(s.student_id)
    return false
  })
}
