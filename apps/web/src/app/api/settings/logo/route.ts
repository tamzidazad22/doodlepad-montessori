import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireOperatorSchool } from '@/lib/auth/operator'
import { createAdminClient } from '@/lib/supabase/admin'
import { imageKind } from '@/lib/image-kind'
import { schoolLogoUrl } from '@/lib/school-settings'

const BUCKET = 'school-logos'
const MAX_BYTES = 1024 * 1024

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Creates the public logo bucket the first time it is needed. */
async function ensureBucket(admin: ReturnType<typeof createAdminClient>) {
  const { data } = await admin.storage.getBucket(BUCKET)
  if (data) return
  const { error } = await admin.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  })
  if (error && !/already exists/i.test(error.message)) throw new Error('Logo storage is not ready.')
}

/** Upload or replace the school logo. Operators only; PNG, JPEG or WebP up to 1 MB. */
export async function POST(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  if (Number(req.headers.get('content-length') || 0) > MAX_BYTES + 50_000)
    return fail('Use an image under 1 MB.', 413)

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_BYTES)
    return fail('Choose an image under 1 MB.', 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  // Judge the file by its contents, not by the name or type the browser claims.
  const kind = imageKind(bytes)
  if (!kind) return fail('Use a PNG, JPEG or WebP image.', 400)

  const admin = createAdminClient()
  try {
    await ensureBucket(admin)
    const { data: school } = await admin
      .from('schools')
      .select('logo_path')
      .eq('id', access.schoolId)
      .maybeSingle()
    const path = `${access.schoolId}/${randomUUID()}.${kind.ext}`
    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: kind.type, upsert: false })
    if (uploadError) return fail('The logo could not be uploaded. Try again.', 500)
    const { error } = await admin.from('schools').update({ logo_path: path }).eq('id', access.schoolId)
    if (error) {
      await admin.storage.from(BUCKET).remove([path])
      return fail(
        error.code === '42703' || error.code === 'PGRST204'
          ? 'Logos need the latest database update. Ask whoever manages your database to apply it.'
          : 'The logo could not be saved. Try again.',
        error.code === '42703' || error.code === 'PGRST204' ? 409 : 500,
      )
    }
    if (school?.logo_path) await admin.storage.from(BUCKET).remove([school.logo_path as string])
    return NextResponse.json({ logoUrl: schoolLogoUrl(path) })
  } catch {
    return fail('The logo could not be uploaded. Try again.', 500)
  }
}

export async function DELETE() {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)
  const admin = createAdminClient()
  const { data: school, error: readError } = await admin
    .from('schools')
    .select('logo_path')
    .eq('id', access.schoolId)
    .maybeSingle()
  if (readError) return NextResponse.json({ logoUrl: null })
  const { error } = await admin.from('schools').update({ logo_path: null }).eq('id', access.schoolId)
  if (error) return fail('The logo could not be removed. Try again.', 500)
  if (school?.logo_path) await admin.storage.from(BUCKET).remove([school.logo_path as string])
  return NextResponse.json({ logoUrl: null })
}
