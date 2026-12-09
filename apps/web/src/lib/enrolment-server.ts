import 'server-only'
import { randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { EnrolmentFormSettings } from '@/lib/enrolment'

export const PHOTO_BUCKET = 'enrolment-photos'
export const MAX_PHOTO_BYTES = 512 * 1024

const FORM_COLUMNS =
  'id,school_id,token,is_open,intro,program_details,activities,waiver_text,terms_text,sibling_discount_note'

export type EnrolmentFormRow = EnrolmentFormSettings & {
  id: string
  school_id: string
  token: string
}

export const newFormToken = () => randomBytes(18).toString('base64url')

/** The form behind a public link, or null when the link is not one of ours. */
export async function findFormByToken(admin: SupabaseClient, token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const { data, error } = await admin
    .from('enrolment_forms')
    .select(FORM_COLUMNS)
    .eq('token', token)
    .maybeSingle()
  if (error) throw new Error('The form could not be loaded.')
  return (data as EnrolmentFormRow | null) ?? null
}

/** The school's form, made (closed) the first time the operator asks for it. */
export async function getOrCreateForm(admin: SupabaseClient, schoolId: string) {
  const read = () =>
    admin.from('enrolment_forms').select(FORM_COLUMNS).eq('school_id', schoolId).maybeSingle()
  const first = await read()
  if (first.error) throw new Error('The enrollment form could not be loaded.')
  if (first.data) return first.data as EnrolmentFormRow
  const { error } = await admin
    .from('enrolment_forms')
    .insert({ school_id: schoolId, token: newFormToken() })
  // A concurrent request may have created it first; reading again covers that.
  if (error && error.code !== '23505') throw new Error('The enrollment form could not be created.')
  const again = await read()
  if (again.error || !again.data) throw new Error('The enrollment form could not be created.')
  return again.data as EnrolmentFormRow
}

/** Creates the private photo bucket the first time it is needed. */
export async function ensurePhotoBucket(admin: SupabaseClient) {
  const { data } = await admin.storage.getBucket(PHOTO_BUCKET)
  if (data) return
  const { error } = await admin.storage.createBucket(PHOTO_BUCKET, {
    public: false,
    fileSizeLimit: MAX_PHOTO_BYTES,
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  })
  if (error && !/already exists/i.test(error.message)) throw new Error('Photo storage is not ready.')
}

/** Escapes percent, underscore and backslash so an email is matched literally by ilike. */
export const literalLike = (value: string) => value.replace(/[\\%_]/g, '\\$&')
