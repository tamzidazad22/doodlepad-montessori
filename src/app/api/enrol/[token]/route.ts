import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { formContent, parseApplication } from '@/lib/enrolment'
import {
  ensurePhotoBucket,
  findFormByToken,
  literalLike,
  MAX_PHOTO_BYTES,
  PHOTO_BUCKET,
} from '@/lib/enrolment-server'
import { imageKind } from '@/lib/image-kind'
import { getSchoolEnrolmentSettings } from '@/lib/enrolment-settings-server'
import {
  validateCustomAnswers,
  saveInMemoryCustomAnswers,
} from '@/lib/enrolment-custom-questions'
import {
  checkRequiredCoreFields,
  getVisibleCustomQuestions,
  isSecondGuardianEnabled,
  resolveCoreFields,
} from '@/lib/enrolment-form-builder'

type Params = { params: Promise<{ token: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

const FORM_PER_HOUR = 60
const EMAIL_PER_DAY = 3
const MAX_BODY_BYTES = 4 * 1024 * 1024

/**
 * Public endpoint: get public enrollment form details and custom intake questions.
 */
export async function GET(req: NextRequest, { params }: Params) {
  const { token } = await params
  const admin = createAdminClient()
  let row
  try {
    row = await findFormByToken(admin, token)
  } catch {
    return fail('The form could not be loaded. Try again shortly.', 503)
  }
  if (!row) return fail('This enrollment link is not valid.', 404)

  const settings = await getSchoolEnrolmentSettings(admin, row.school_id)
  return NextResponse.json({
    form: {
      is_open: row.is_open,
      content: formContent(row),
    },
    custom_questions: getVisibleCustomQuestions(settings.custom_questions, settings.form_builder),
    form_builder: settings.form_builder,
  })
}

/**
 * Public endpoint: a parent submits an application through the school's shared link. Nothing is
 * created for the family until the operator approves it. The proxy skips /api and RLS keeps the
 * tables private, so this writes with the service-role client after checking everything itself.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY_BYTES)
    return fail('The photos are too large. Use smaller photos.', 413)
  const form = await req.formData().catch(() => null)
  if (!form) return fail('Invalid request.', 400)

  // Real people never see this field; bots fill it in. Pretend it worked so they move on.
  if (String(form.get('website') ?? '').trim()) return NextResponse.json({ ok: true })

  let data: unknown
  try {
    data = JSON.parse(String(form.get('data') ?? ''))
  } catch {
    return fail('Invalid request.', 400)
  }

  const admin = createAdminClient()
  let row
  try {
    row = await findFormByToken(admin, token)
  } catch {
    return fail('The form could not be loaded. Try again shortly.', 503)
  }
  if (!row) return fail('This enrollment link is not valid.', 404)
  if (!row.is_open) return fail('This school is not taking applications right now.', 403)

  const settings = await getSchoolEnrolmentSettings(admin, row.school_id)
  const builder = settings.form_builder
  const coreFields = resolveCoreFields(builder)
  const parsed = parseApplication(data, formContent(row).activities, new Date(), {
    coreFields,
    secondGuardianEnabled: isSecondGuardianEnabled(builder),
  })
  if ('error' in parsed) return fail(parsed.error, 400)
  const { application } = parsed
  const photos = application.children.map((_, index) => {
    const file = form.get(`photo_${index}`)
    return coreFields.child_photo.enabled && file instanceof File && file.size > 0 ? file : null
  })
  const missing = checkRequiredCoreFields(application, coreFields, photos.map(Boolean))
  if (missing) return fail(missing, 400)

  const questions = getVisibleCustomQuestions(settings.custom_questions, builder)
  const rawDataObj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const submittedAnswers =
    rawDataObj.custom_answers && typeof rawDataObj.custom_answers === 'object'
      ? (rawDataObj.custom_answers as Record<string, unknown>)
      : {}
  const customAnswers = Object.fromEntries(
    questions.filter((question) => Object.hasOwn(submittedAnswers, question.id))
      .map((question) => [question.id, submittedAnswers[question.id]]),
  )
  const answerValidation = validateCustomAnswers(questions, customAnswers)
  if (!answerValidation.valid) {
    const firstErr = Object.values(answerValidation.errors)[0]
    return fail(firstErr || 'Please check your answers to the intake questions.', 400)
  }

  // Gentle throttles in place of a captcha: per form per hour, and per email per day.
  const applicationStatuses = ['pending', 'approved', 'rejected']
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()
  const [recent, sameEmail] = await Promise.all([
    admin
      .from('enrolment_applications')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', row.id)
      .in('status', applicationStatuses)
      .gte('created_at', hourAgo),
    admin
      .from('enrolment_applications')
      .select('id', { count: 'exact', head: true })
      .eq('form_id', row.id)
      .in('status', applicationStatuses)
      .ilike('parent_email', literalLike(application.parent_email))
      .gte('created_at', dayAgo),
  ])
  if (recent.error || sameEmail.error) return fail('Your application could not be saved. Try again.', 503)
  if ((recent.count ?? 0) >= FORM_PER_HOUR)
    return fail('The form is very busy right now. Try again in a little while.', 429)
  if ((sameEmail.count ?? 0) >= EMAIL_PER_DAY)
    return fail('You have already sent several applications today. The school will be in touch.', 429)

  // Photos: judged by their contents, small, and stored privately under the application.
  const id = randomUUID()
  const uploaded: string[] = []
  const cleanup = () => admin.storage.from(PHOTO_BUCKET).remove(uploaded).catch(() => undefined)
  try {
    for (const [index, child] of application.children.entries()) {
      const file = photos[index]
      if (!file) continue
      if (file.size > MAX_PHOTO_BYTES) {
        await cleanup()
        return fail(`Child ${index + 1}: use a smaller photo.`, 413)
      }
      const bytes = new Uint8Array(await file.arrayBuffer())
      const kind = imageKind(bytes)
      if (!kind) {
        await cleanup()
        return fail(`Child ${index + 1}: use a PNG, JPEG or WebP photo.`, 400)
      }
      if (!uploaded.length) await ensurePhotoBucket(admin)
      const path = `${row.school_id}/${id}/${index}.${kind.ext}`
      const { error } = await admin.storage
        .from(PHOTO_BUCKET)
        .upload(path, bytes, { contentType: kind.type, upsert: false })
      if (error) {
        await cleanup()
        return fail('A photo could not be uploaded. Try again, or leave the photo out.', 500)
      }
      uploaded.push(path)
      child.photo_path = path
    }
  } catch {
    await cleanup()
    return fail('A photo could not be uploaded. Try again, or leave the photo out.', 500)
  }

  saveInMemoryCustomAnswers(id, customAnswers)

  let insertResult = await admin.from('enrolment_applications').insert({
    id,
    school_id: row.school_id,
    form_id: row.id,
    ...application,
    custom_answers: customAnswers,
  })

  // If column custom_answers is not present yet in schema, fallback to insert without it
  if (
    insertResult.error &&
    (insertResult.error.code === '42703' || insertResult.error.code === 'PGRST204')
  ) {
    insertResult = await admin.from('enrolment_applications').insert({
      id,
      school_id: row.school_id,
      form_id: row.id,
      ...application,
    })
  }

  if (insertResult.error) {
    await cleanup()
    return fail('Your application could not be saved. Please try again.', 500)
  }
  return NextResponse.json({ ok: true })
}
