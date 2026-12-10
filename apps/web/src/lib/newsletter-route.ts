import 'server-only'
import { NextResponse } from 'next/server'
import { logServerError } from '@/lib/server-error-logger'
import { workflowAccess, type WorkflowAccess } from '@/lib/workflow-access'
import { normalizeModuleVisibility } from '@/lib/modules'
import { authorizeNewsletterAccess, type NewsletterContext } from '@/lib/newsletter-access'
import type { SchoolClass } from '@/lib/classes'

// Shared plumbing for the newsletter routes and page (NL-1). The school always comes from the
// signed-in user; nothing about tenancy is read from the request.

export type NewsletterRequestContext = NewsletterContext<SchoolClass> & {
  schoolId: string
  schoolName: string
  actorId: string
  /** The signed-in operator's own address, used only for test sends to themselves. */
  actorEmail: string | null
  db: WorkflowAccess['db']
}

export type NewsletterContextResult =
  | { ok: true; ctx: NewsletterRequestContext }
  | { ok: false; status: number; error: string }

/** Signs the user in, resolves their school, loads module visibility and applies the operator and module gate. */
export async function newsletterContext(): Promise<NewsletterContextResult> {
  const access = await workflowAccess()
  if ('error' in access) return { ok: false, status: access.status as number, error: access.error as string }
  // Teachers, students and parents never reach a school lookup.
  const gate0 = authorizeNewsletterAccess({ role: access.role, moduleVisibility: { communication: true } })
  if (!gate0.ok) return gate0
  const schoolId = access.schoolIds[0]
  if (!schoolId) return { ok: false, status: 403, error: 'Set up your school first.' }
  const { data, error } = await access.db.from('schools').select('name,module_visibility').eq('id', schoolId).maybeSingle()
  if (error) throw new Error('School settings could not be loaded.')
  const moduleVisibility = normalizeModuleVisibility(data?.module_visibility)
  const gate = authorizeNewsletterAccess({ role: access.role, moduleVisibility })
  if (!gate.ok) return gate
  return {
    ok: true,
    ctx: {
      role: access.role,
      moduleVisibility,
      classes: access.classes,
      schoolId,
      schoolName: typeof data?.name === 'string' ? data.name : '',
      actorId: access.user.id,
      actorEmail: typeof access.user.email === 'string' && access.user.email.includes('@') ? access.user.email : null,
      db: access.db,
    },
  }
}

export const errorResponse = (e: { status: number; error: string }) =>
  NextResponse.json({ error: e.error }, { status: e.status })

export function serverError(e: unknown, endpoint = '/api/newsletter') {
  void logServerError({ endpoint, error: e })
  const message = e instanceof Error && e.message ? e.message : 'Newsletters could not be loaded. Try again.'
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
