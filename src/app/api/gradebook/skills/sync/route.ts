import { NextRequest, NextResponse } from 'next/server'
import { authorizeGradebookClass } from '@/lib/gradebook-access'
import { syncSkillsFromGoals } from '@/lib/gradebook-server'
import { BAD_BODY, errorResponse, gradebookContext, readBody, serverError } from '@/lib/gradebook-route'

// POST /api/gradebook/skills/sync { classId } -> add skills for goals in the class plans (never duplicates) and report what was found.
export async function POST(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const access = authorizeGradebookClass(c.ctx, (body as { classId?: unknown })?.classId)
    if (!access.ok) return errorResponse(access)
    // created, alreadyPresent, archivedSkipped, goalsFound and hasPlans let the screen explain the outcome.
    const result = await syncSkillsFromGoals(c.ctx.schoolId, access.klass.id, c.ctx.actorId)
    return NextResponse.json(result)
  } catch (e) {
    return serverError(e)
  }
}
