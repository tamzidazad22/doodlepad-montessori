import 'server-only'
import { NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { normalizeModuleVisibility } from '@/lib/modules'
import { logServerError } from '@/lib/server-error-logger'

export async function montessoriContext() {
  const access = await workflowAccess()
  if ('error' in access) {
    return { ok: false as const, status: access.status as number, error: access.error as string }
  }
  if (access.role !== 'operator' && access.role !== 'teacher_guide') {
    return { ok: false as const, status: 403, error: 'Montessori curriculum is restricted to educators and school operators.' }
  }
  const schoolId = access.schoolIds[0]
  if (!schoolId) {
    return { ok: false as const, status: 403, error: 'Set up your school first.' }
  }
  const { data, error } = await access.db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
  if (error) {
    return { ok: false as const, status: 500, error: 'School settings could not be loaded.' }
  }
  const moduleVisibility = normalizeModuleVisibility(data?.module_visibility)
  if (!moduleVisibility['curriculum.montessori']) {
    return { ok: false as const, status: 403, error: 'Montessori curriculum module is not enabled for this school.' }
  }
  return {
    ok: true as const,
    schoolId,
    actorId: access.user.id,
    role: access.role,
    db: access.db,
  }
}

export function errorResponse(e: { status: number; error: string }) {
  return NextResponse.json({ error: e.error }, { status: e.status })
}

export function serverError(e: unknown, endpoint = '/api/montessori') {
  void logServerError({ endpoint, error: e })
  const message = e instanceof Error && e.message ? e.message : 'An unexpected error occurred. Try again.'
  return NextResponse.json({ error: message }, { status: 500 })
}
