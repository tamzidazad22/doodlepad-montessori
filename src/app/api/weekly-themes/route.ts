import { NextRequest, NextResponse } from 'next/server'
import {
  authorizeThemeRead,
  canManageTheme,
  isThemeId,
  parseThemeListQuery,
  parseThemeRequest,
} from '@/lib/weekly-theme-access'
import { deleteTheme, getTheme, listThemes, saveTheme } from '@/lib/weekly-theme-server'
import { BAD_BODY, errorResponse, readBody, serverError, themeContext } from '@/lib/weekly-theme-route'
import { upsertSkillsFromTheme } from '@/lib/gradebook-server'

// GET /api/weekly-themes?from=yyyy-mm-dd&to=yyyy-mm-dd&classId=... -> themes overlapping the range.
// Operators see school-wide and every class theme; teachers see school-wide and their classes' themes.
export async function GET(req: NextRequest) {
  try {
    const c = await themeContext()
    if (!c.ok) return errorResponse(c)
    const query = parseThemeListQuery(req.nextUrl.searchParams)
    if (!query.ok) return errorResponse(query)
    const scope = authorizeThemeRead(c.ctx, query.value.classId)
    if (!scope.ok) return errorResponse(scope)
    const themes = await listThemes(c.ctx.schoolId, { from: query.value.from, to: query.value.to, classIds: scope.classIds })
    return NextResponse.json({ themes })
  } catch (e) {
    return serverError(e)
  }
}

// POST /api/weekly-themes { classId?, weekStart, question, descriptionHtml?, thumbnailPath?, attachments?, subjectFocus?, version? }
// Omit classId for the school-wide theme (operators only). Omit version (or 0) to create; send the
// current version to update.
export async function POST(req: NextRequest) {
  try {
    const c = await themeContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseThemeRequest(body)
    if (!parsed.ok) return errorResponse(parsed)
    const allowed = canManageTheme(c.ctx, { class_id: parsed.value.classId })
    if (!allowed.ok) return errorResponse(allowed)
    const result = await saveTheme({
      schoolId: c.ctx.schoolId,
      actorId: c.ctx.actorId,
      classId: parsed.value.classId,
      input: parsed.value.input,
      version: parsed.value.version,
    })
    if (!result.ok) return errorResponse(result)
    try {
      await upsertSkillsFromTheme({
        schoolId: c.ctx.schoolId,
        actorId: c.ctx.actorId,
        classId: parsed.value.classId,
        subjectFocus: parsed.value.input.subject_focus,
        question: parsed.value.input.question,
      })
    } catch {
      // Skills sync is best-effort; don't block the theme save response.
    }
    return NextResponse.json({ theme: result.theme }, { status: parsed.value.version === 0 ? 201 : 200 })
  } catch (e) {
    return serverError(e)
  }
}

// DELETE /api/weekly-themes?id=...&version=... (version optional) -> removes one theme.
export async function DELETE(req: NextRequest) {
  try {
    const c = await themeContext()
    if (!c.ok) return errorResponse(c)
    const id = req.nextUrl.searchParams.get('id')
    if (!isThemeId(id)) return errorResponse({ status: 400, error: 'Choose a theme.' })
    const rawVersion = req.nextUrl.searchParams.get('version')
    const version = rawVersion === null ? undefined : Number(rawVersion)
    if (version !== undefined && (!Number.isInteger(version) || version < 1))
      return errorResponse({ status: 400, error: 'Refresh the page before deleting this theme.' })
    const theme = await getTheme(c.ctx.schoolId, id)
    if (!theme) return errorResponse({ status: 404, error: 'That theme could not be found.' })
    const allowed = canManageTheme(c.ctx, theme)
    if (!allowed.ok) return errorResponse(allowed)
    const result = await deleteTheme(c.ctx.schoolId, id, { actorId: c.ctx.actorId }, c.ctx, version)
    if (!result.ok) return errorResponse(result)
    return NextResponse.json({ id, deleted: true })
  } catch (e) {
    return serverError(e)
  }
}
