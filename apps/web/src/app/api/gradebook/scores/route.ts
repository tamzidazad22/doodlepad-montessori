import { NextRequest, NextResponse } from 'next/server'
import { authorizeGradebookClass, parseScoreRequest } from '@/lib/gradebook-access'
import { findMissingEvidenceFiles, listSkills, saveScore } from '@/lib/gradebook-server'
import { BAD_BODY, errorResponse, gradebookContext, readBody, serverError } from '@/lib/gradebook-route'

// POST /api/gradebook/scores { classId, studentId, skillId, level, note?, attempt?, version? }
// Omit attempt for a new attempt; send attempt and its current version to edit it.
export async function POST(req: NextRequest) {
  try {
    const c = await gradebookContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const access = authorizeGradebookClass(c.ctx, (body as { classId?: unknown })?.classId)
    if (!access.ok) return errorResponse(access)
    const parsed = parseScoreRequest(body, access.klass)
    if (!parsed.ok) return errorResponse(parsed)
    const { classId, studentId, skillId, version, input } = parsed.value
    const skills = await listSkills(c.ctx.schoolId, { classId })
    if (!skills.some((s) => s.id === skillId))
      return errorResponse({ status: 422, error: 'That skill is not available for this class.' })
    // Every attached file must exist in this school (GB-4); unknown or cross-school ids are refused.
    const missing = await findMissingEvidenceFiles(
      c.ctx.schoolId,
      ((input.evidence as { file_id?: string }[] | undefined) ?? []).flatMap((e) => (e.file_id ? [e.file_id] : [])),
    )
    if (missing.length)
      return errorResponse({ status: 422, error: 'One of the attached files could not be found. Remove it and try again.' })
    const result = await saveScore({
      schoolId: c.ctx.schoolId,
      actorId: c.ctx.actorId,
      studentId,
      skillId,
      input: { ...input, classId },
      version,
    })
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ score: result.score }, { status: input.attempt === undefined ? 201 : 200 })
  } catch (e) {
    return serverError(e)
  }
}
