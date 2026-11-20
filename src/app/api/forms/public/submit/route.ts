import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { applyMissingInfoSubmission } from '@/lib/missing-information-server'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

const FORM_PER_HOUR = 60
const EMAIL_PER_DAY = 3
const MAX_BODY_BYTES = 32 * 1024

/**
 * Public, no-auth endpoint for submitting an operator-designed inquiry/EOI form.
 * Saves the response to form_responses so it appears in the operator's Forms tab.
 */
export async function POST(req: NextRequest) {
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
    return fail('Your submission is too large. Please shorten your answers.', 413)
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Invalid request.', 400)

  const { formId, name, email, answers, website, studentId } = body as Record<string, unknown>

  // Honeypot: bots fill this in; real people never see it.
  if (typeof website === 'string' && website.trim()) {
    return NextResponse.json({ ok: true })
  }

  if (typeof formId !== 'string' || !formId.trim()) {
    return fail('Form ID is required.', 400)
  }
  if (typeof name !== 'string' || !name.trim()) {
    return fail('Your name is required.', 400)
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return fail('A valid email address is required.', 400)
  }

  const admin = createAdminClient()

  const { data: form } = await admin
    .from('forms')
    .select('id, school_id')
    .eq('id', formId.trim())
    .eq('status', 'published')
    .maybeSingle()

  if (!form) return fail('This form is not available.', 404)

  const normalizedEmail = email.trim().toLowerCase()
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()

  const [recentCount, sameEmailCount] = await Promise.all([
    admin
      .from('form_responses')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', form.id)
      .gte('submitted_at', hourAgo),
    admin
      .from('form_responses')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', form.id)
      .ilike('parent_email', normalizedEmail)
      .gte('submitted_at', dayAgo),
  ])

  if ((recentCount.count ?? 0) >= FORM_PER_HOUR) {
    return fail('This form is very busy right now. Please try again in a little while.', 429)
  }
  if ((sameEmailCount.count ?? 0) >= EMAIL_PER_DAY) {
    return fail('You have already submitted this form recently. The school will be in touch.', 429)
  }

  const safeAnswers =
    answers && typeof answers === 'object' && !Array.isArray(answers)
      ? (answers as Record<string, unknown>)
      : {}

  const targetStudentId =
    typeof studentId === 'string' && studentId.trim() ? studentId.trim() : null

  const { error } = await admin.from('form_responses').insert({
    id: randomUUID(),
    form_id: form.id,
    school_id: form.school_id,
    student_id: targetStudentId,
    parent_email: normalizedEmail,
    answers: {
      ...Object.fromEntries(
        Object.entries(safeAnswers).map(([k, v]) => [k, String(v ?? '')]),
      ),
      _responder_name: name.trim(),
    },
    submitted_at: new Date().toISOString(),
  })

  if (error) return fail('Your submission could not be saved. Please try again.', 500)

  if (targetStudentId && safeAnswers) {
    try {
      await applyMissingInfoSubmission(admin, form.school_id, targetStudentId, safeAnswers)
    } catch (applyErr) {
      console.error('Failed to auto-populate missing information (public):', applyErr)
    }
  }

  return NextResponse.json({ ok: true })
}
