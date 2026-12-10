import 'server-only'
import { NextResponse } from 'next/server'
import { logServerError } from '@/lib/server-error-logger'
import { workflowAccess, type WorkflowAccess } from '@/lib/workflow-access'
import { listGoalCandidates, listScoresForClass, listSkills, planIdsFromAssignments } from '@/lib/gradebook-server'
import { normalizeModuleVisibility } from '@/lib/modules'
import { authorizeGradebookAccess, type GradebookContext } from '@/lib/gradebook-access'
import type { SchoolClass } from '@/lib/classes'

// Shared plumbing for the gradebook routes (GB-2). The school always comes from the signed-in
// user; nothing about tenancy is read from the request.

export type GradebookRequestContext = GradebookContext<SchoolClass> & {
  schoolId: string
  actorId: string
  db: WorkflowAccess['db']
  classes: SchoolClass[]
}

export type GradebookContextResult =
  | { ok: true; ctx: GradebookRequestContext }
  | { ok: false; status: number; error: string }

/** Signs the user in, resolves their school, loads module visibility and applies the role and module gate. */
export async function gradebookContext(): Promise<GradebookContextResult> {
  const access = await workflowAccess()
  if ('error' in access) return { ok: false, status: access.status as number, error: access.error as string }
  const gate0 = authorizeGradebookAccess({ role: access.role, moduleVisibility: { gradebook: true } })
  if (!gate0.ok) return gate0 // students and parents never reach a school lookup
  const schoolId = access.schoolIds[0]
  if (!schoolId) return { ok: false, status: 403, error: 'Set up your school first.' }
  const { data, error } = await access.db
    .from('schools')
    .select('module_visibility')
    .eq('id', schoolId)
    .maybeSingle()
  if (error) throw new Error('School settings could not be loaded.')
  const moduleVisibility = normalizeModuleVisibility(data?.module_visibility)
  const gate = authorizeGradebookAccess({ role: access.role, moduleVisibility })
  if (!gate.ok) return gate
  return {
    ok: true,
    ctx: {
      role: access.role,
      moduleVisibility,
      classes: access.classes,
      schoolId,
      actorId: access.user.id,
      db: access.db,
    },
  }
}

export const errorResponse = (e: { status: number; error: string }) =>
  NextResponse.json({ error: e.error }, { status: e.status })

export function serverError(e: unknown, endpoint = '/api/gradebook') {
  void logServerError({ endpoint, error: e })
  const message = e instanceof Error && e.message ? e.message : 'The gradebook could not be loaded. Try again.'
  return NextResponse.json({ error: message }, { status: 500 })
}

export async function readBody(req: Request): Promise<unknown | null> {
  try {
    return await req.json()
  } catch {
    return null
  }
}

export const BAD_BODY = { status: 400, error: 'Send the details as JSON.' }

/** Roster, active skills and every score for one class. Archived skills are left out. */
export async function loadClassGradebook(ctx: GradebookRequestContext, klass: SchoolClass) {
  const ids = klass.student_ids ?? []
  const [skills, scores, studentRes] = await Promise.all([
    listSkills(ctx.schoolId, { classId: klass.id }),
    listScoresForClass(ctx.schoolId, klass.id),
    ids.length
      ? ctx.db
          .from('students')
          .select('id,first_name,last_name,status')
          .eq('school_id', ctx.schoolId)
          .in('id', ids)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (studentRes.error) throw new Error('Students could not be loaded.')
  const students = (studentRes.data ?? [])
    .filter((s) => s.status === 'active')
    .map((s) => ({ id: s.id as string, name: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Student' }))
  // Why a class may have no skills: no plan assigned, or plans without goals. The goal count is only
  // looked up when the grid would be empty (one extra school-scoped read); otherwise it is null.
  const planIds = planIdsFromAssignments(klass.assignments)
  const goalCount = skills.length === 0 && planIds.length ? (await listGoalCandidates(ctx.schoolId, planIds)).length : null
  return {
    class: { id: klass.id, name: klass.name },
    students,
    skills,
    scores,
    hasPlans: planIds.length > 0,
    goalCount,
  }
}
