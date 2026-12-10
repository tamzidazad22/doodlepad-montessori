import 'server-only'
import { NextResponse } from 'next/server'
import { logServerError } from '@/lib/server-error-logger'
import { workflowAccess, type WorkflowAccess } from '@/lib/workflow-access'
import { normalizeModuleVisibility } from '@/lib/modules'
import { authorizeThemeAccess, type ThemeContext } from '@/lib/weekly-theme-access'
import type { SchoolClass } from '@/lib/classes'

// Shared plumbing for the weekly theme routes (WT-1). The school always comes from the signed-in
// user; nothing about tenancy is read from the request.

export type ThemeRequestContext = ThemeContext<SchoolClass> & {
  schoolId: string
  actorId: string
  db: WorkflowAccess['db']
}

export type ThemeContextResult =
  | { ok: true; ctx: ThemeRequestContext }
  | { ok: false; status: number; error: string }

/** Signs the user in, resolves their school, loads module visibility and applies the role and module gate. */
export async function themeContext(): Promise<ThemeContextResult> {
  const access = await workflowAccess()
  if ('error' in access) return { ok: false, status: access.status as number, error: access.error as string }
  // Students and parents never reach a school lookup.
  const gate0 = authorizeThemeAccess({ role: access.role, moduleVisibility: { curriculum: true } })
  if (!gate0.ok) return gate0
  const schoolId = access.schoolIds[0]
  if (!schoolId) return { ok: false, status: 403, error: 'Set up your school first.' }
  const { data, error } = await access.db.from('schools').select('module_visibility').eq('id', schoolId).maybeSingle()
  if (error) throw new Error('School settings could not be loaded.')
  const moduleVisibility = normalizeModuleVisibility(data?.module_visibility)
  const gate = authorizeThemeAccess({ role: access.role, moduleVisibility })
  if (!gate.ok) return gate
  return {
    ok: true,
    ctx: { role: access.role, moduleVisibility, classes: access.classes, schoolId, actorId: access.user.id, db: access.db },
  }
}

export const errorResponse = (e: { status: number; error: string }) =>
  NextResponse.json({ error: e.error }, { status: e.status })

export function serverError(e: unknown, endpoint = '/api/weekly-themes') {
  void logServerError({ endpoint, error: e })
  const message = e instanceof Error && e.message ? e.message : 'Weekly themes could not be loaded. Try again.'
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
