import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { errorResponse, serverError, themeContext } from '@/lib/weekly-theme-route'
import {
  checkThemeUpload,
  cleanFileName,
  THEME_FILE_BUCKET,
  themeFileFolder,
} from '@/lib/weekly-theme-files'

// POST /api/weekly-themes/upload (multipart: file, kind = thumbnail | attachment)
// Stores one file under weekly-themes/<school>/ and returns { name, path, size, type, url }.
// Only school leaders and teachers (with weekly themes switched on) may upload; the school comes
// from the session, never from the request.
export async function POST(req: NextRequest) {
  try {
    const c = await themeContext()
    if (!c.ok) return errorResponse(c)
    const form = await req.formData().catch(() => null)
    if (!form) return errorResponse({ status: 400, error: 'Send the file as form data.' })
    const file = form.get('file')
    if (!(file instanceof File)) return errorResponse({ status: 400, error: 'Choose a file to upload.' })
    const checked = checkThemeUpload(form.get('kind'), file)
    if (!checked.ok) return errorResponse(checked)

    const name = cleanFileName(file.name)
    const path = `${themeFileFolder(c.ctx.schoolId)}${randomUUID()}/${name.replace(/[^\w.\- ]+/g, '_')}`
    const admin = createAdminClient()
    const { error } = await admin.storage
      .from(THEME_FILE_BUCKET)
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false })
    if (error) return errorResponse({ status: 500, error: 'The file could not be uploaded. Try again.' })
    const { data } = await admin.storage.from(THEME_FILE_BUCKET).createSignedUrl(path, 3600)
    return NextResponse.json(
      { file: { name, path, size: file.size, type: file.type, url: data?.signedUrl ?? null } },
      { status: 201 },
    )
  } catch (e) {
    return serverError(e)
  }
}
