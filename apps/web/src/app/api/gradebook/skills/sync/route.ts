import { NextRequest, NextResponse } from 'next/server'
import { authorizeGradebookClass } from '@/lib/gradebook-access'
import { syncSkillsFromGoals, syncSkillsFromCurriculumTopics, syncSkillsFromWeeklyThemes, syncSkillsFromMontessoriAlbums } from '@/lib/gradebook-server'
import { BAD_BODY, errorResponse, gradebookContext, readBody, serverError } from '@/lib/gradebook-route'

// POST /api/gradebook/skills/sync { classId, source? } -> sync skills from the chosen source.
export async function POST(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const access = authorizeGradebookClass(c.ctx, (body as { classId?: unknown })?.classId)
    if (!access.ok) return errorResponse(access)
    const source = (body as { source?: unknown })?.source
    let result
    if (source === 'curriculum_topics') {
      result = await syncSkillsFromCurriculumTopics(c.ctx.schoolId, access.klass.id, c.ctx.actorId)
    } else if (source === 'weekly_themes') {
      result = await syncSkillsFromWeeklyThemes(c.ctx.schoolId, access.klass.id, c.ctx.actorId)
    } else if (source === 'montessori_albums') {
      result = await syncSkillsFromMontessoriAlbums(c.ctx.schoolId, access.klass.id, c.ctx.actorId)
    } else {
      result = await syncSkillsFromGoals(c.ctx.schoolId, access.klass.id, c.ctx.actorId)
    }
    return NextResponse.json(result)
  } catch (e) {
    return serverError(e)
  }
}
