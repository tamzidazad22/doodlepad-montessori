import { NextRequest, NextResponse } from 'next/server'
import { authorizeGradebookClass, canManageSkill, isId, parseSkillRequest } from '@/lib/gradebook-access'
import { archiveSkill, createCustomSkill, listSkills } from '@/lib/gradebook-server'
import { BAD_BODY, errorResponse, gradebookContext, readBody, serverError } from '@/lib/gradebook-route'

// POST /api/gradebook/skills { classId, name, subject?, description? } -> create a custom skill.
export async function POST(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const access = authorizeGradebookClass(c.ctx, (body as { classId?: unknown })?.classId)
    if (!access.ok) return errorResponse(access)
    const parsed = parseSkillRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const result = await createCustomSkill(c.ctx.schoolId, c.ctx.actorId, {
      ...parsed.value,
      classId: access.klass.id,
    })
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ skill: result.skill }, { status: 201 })
  } catch (e) {
    return serverError(e)
  }
}

// PATCH /api/gradebook/skills { skillId, archived? } -> archive (default) or restore a skill.
export async function PATCH(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const body = (await readBody(req)) as { skillId?: unknown; archived?: unknown } | null
    if (body === null || typeof body !== 'object') return errorResponse(BAD_BODY)
    if (!isId(body.skillId)) return errorResponse({ status: 422, error: 'Choose a skill.' })
    if (body.archived !== undefined && typeof body.archived !== 'boolean')
      return errorResponse({ status: 422, error: 'Archived must be true or false.' })
    const skill = (await listSkills(c.ctx.schoolId, { includeArchived: true })).find((s) => s.id === body.skillId)
    if (!skill) return errorResponse({ status: 404, error: 'That skill could not be found.' })
    const allowed = canManageSkill(c.ctx, skill)
    if (!allowed.ok) return errorResponse(allowed)
    const archived = body.archived ?? true
    if (!(await archiveSkill(c.ctx.schoolId, skill.id, archived)))
      return errorResponse({ status: 404, error: 'That skill could not be found.' })
    return NextResponse.json({ skillId: skill.id, archived })
  } catch (e) {
    return serverError(e)
  }
}
