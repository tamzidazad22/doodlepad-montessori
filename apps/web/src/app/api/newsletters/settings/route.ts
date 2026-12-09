import { NextRequest, NextResponse } from 'next/server'
import { normalizeModuleVisibility } from '@/lib/modules'
import { parseNewsletterSettings, parseSettingsRequest, serializeNewsletterSettings } from '@/lib/newsletter-settings'
import { BAD_BODY, errorResponse, newsletterContext, readBody, serverError } from '@/lib/newsletter-route'

// PUT /api/newsletters/settings { weeklyThemeEnabled, skillsEnabled, weeklyThemeLabel }
// Saves the school's newsletter section settings inside schools.module_visibility (no new column).
// Operators only (newsletterContext enforces it); the school always comes from the session. The write
// is guarded on the module_visibility value that was read, so a concurrent change is a 409, not a lost update.
export async function PUT(req: NextRequest) {
  try {
    const c = await newsletterContext()
    if (!c.ok) return errorResponse(c)
    const body = await readBody(req)
    if (body === null) return errorResponse(BAD_BODY)
    const parsed = parseSettingsRequest(body)
    if (!parsed.ok) return errorResponse({ status: 400, error: parsed.error })

    const { data: row, error: readError } = await c.ctx.db.from('schools').select('module_visibility').eq('id', c.ctx.schoolId).maybeSingle()
    if (readError || !row) return errorResponse({ status: 500, error: 'Your newsletter settings could not be saved.' })
    const current = row.module_visibility
    const stored = serializeNewsletterSettings(parsed.value)
    // Keep the exact stored shape for everything else: only newsletter_settings changes.
    const base: Record<string, unknown> =
      current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : { ...normalizeModuleVisibility(current) }
    if (stored) base.newsletter_settings = stored
    else delete base.newsletter_settings

    const query = c.ctx.db.from('schools').update({ module_visibility: base }).eq('id', c.ctx.schoolId)
    const guarded = current == null ? query.is('module_visibility', null) : query.filter('module_visibility', 'eq', JSON.stringify(current))
    const { data, error } = await guarded.select('id').maybeSingle()
    if (error) return errorResponse({ status: 500, error: 'Your newsletter settings could not be saved.' })
    if (!data) return errorResponse({ status: 409, error: 'School settings changed. Refresh and save again.' })
    return NextResponse.json({ settings: parseNewsletterSettings(stored) })
  } catch (e) {
    return serverError(e)
  }
}
