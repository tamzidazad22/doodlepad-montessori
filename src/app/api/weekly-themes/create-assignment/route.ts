import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { themeContext, errorResponse, serverError, readBody } from '@/lib/weekly-theme-route'
import { getTheme } from '@/lib/weekly-theme-server'
import { createAssignment } from '@/lib/assignments-server'
import { addDays } from '@/lib/week-calendar'
import { isThemeId } from '@/lib/weekly-theme-access'
import { themeDescriptionText } from '@/lib/weekly-theme'

// POST /api/weekly-themes/create-assignment
// { themeId, classId, title?, instructions?, dueDate? }
// Creates a Friday Community Project assignment from the given weekly theme.
export async function POST(req: NextRequest) {
  try {
    const c = await themeContext()
    if (!c.ok) return errorResponse(c)

    const body = await readBody(req)
    if (!body || typeof body !== 'object') return errorResponse({ status: 400, error: 'Send the details as JSON.' })

    const { themeId, classId, title, instructions, dueDate } = body as Record<string, unknown>

    if (!isThemeId(themeId)) return errorResponse({ status: 400, error: 'Choose a theme.' })
    if (typeof classId !== 'string' || !classId.trim()) return errorResponse({ status: 400, error: 'Choose a class.' })

    const theme = await getTheme(c.ctx.schoolId, themeId as string)
    if (!theme) return errorResponse({ status: 404, error: 'That theme could not be found.' })

    // Friday of the theme week (Monday + 4 days) at 23:59:59Z
    const friday =
      typeof dueDate === 'string' && dueDate.trim()
        ? dueDate.trim()
        : `${addDays(theme.week_start, 4)}T23:59:59Z`

    const assignmentTitle =
      typeof title === 'string' && title.trim()
        ? title.trim()
        : `${theme.question} — Friday Community Project`

    const subjectLines =
      theme.subject_focus?.length
        ? '\n\nSubject Connections:\n' + theme.subject_focus.map((s) => s.focus ? `• ${s.subject}: ${s.focus}` : `• ${s.subject}`).join('\n')
        : ''

    const contextText = themeDescriptionText(theme)

    const defaultInstructions = [
      `Theme Question: ${theme.question}`,
      contextText ? `\nContext: ${contextText}` : '',
      subjectLines,
      "\n\nFriday Community Project:\nInvestigate this question in your local community. Document your findings with photos, field notes, or observations. Submit a 2-minute video reflection or written response describing what you discovered and how it connects to this week's theme question.",
    ].join('')

    const assignment = await createAssignment(createAdminClient(), {
      school_id: c.ctx.schoolId,
      class_id: classId as string,
      title: assignmentTitle,
      subject: theme.subject_focus?.[0]?.subject || 'Community Project',
      instructions:
        typeof instructions === 'string' && instructions.trim()
          ? instructions.trim()
          : defaultInstructions || '',
      submission_types: ['file', 'text', 'video'],
      points: 100,
      grading_type: 'points',
      due_date: friday,
      status: 'published',
      created_by: c.ctx.actorId,
    })

    return NextResponse.json({ ok: true, assignment }, { status: 201 })
  } catch (e) {
    return serverError(e)
  }
}
