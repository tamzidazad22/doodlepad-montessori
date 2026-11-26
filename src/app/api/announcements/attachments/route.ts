import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAnnouncer } from '@/lib/auth/operator'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatFileSize } from '@/lib/rich-content'

const MAX_BYTES = 15 * 1024 * 1024 // 15 MB
const ATTACHMENT_BUCKET = 'learning-resources'

export async function POST(req: NextRequest) {
  try {
    const access = await requireAnnouncer()
    if ('error' in access) {
      return NextResponse.json({ ok: false, error: access.error }, { status: access.status })
    }

    const form = await req.formData().catch(() => null)
    if (!form) {
      return NextResponse.json({ ok: false, error: 'Multipart form data required' }, { status: 400 })
    }

    const file = form.get('file')
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ ok: false, error: 'Please choose a file to upload' }, { status: 400 })
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: 'File size must be under 15 MB' }, { status: 413 })
    }

    const id = randomUUID()
    const cleanName = file.name.replace(/[\x00-\x1f/\\]/g, '').slice(0, 200) || 'Attachment'
    const storagePath = `announcements/${access.schoolId}/${id}/${cleanName}`

    const admin = createAdminClient()
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    let publicUrl = ''
    try {
      const { error: uploadError } = await admin.storage
        .from(ATTACHMENT_BUCKET)
        .upload(storagePath, buffer, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        })

      if (!uploadError) {
        const { data } = admin.storage.from(ATTACHMENT_BUCKET).getPublicUrl(storagePath)
        publicUrl = data?.publicUrl || ''
      }
    } catch {
      // Storage fallback handled below
    }

    // If storage is unconfigured or failed, fallback to base64 data URL
    if (!publicUrl) {
      const base64 = buffer.toString('base64')
      const mime = file.type || 'application/octet-stream'
      publicUrl = `data:${mime};base64,${base64}`
    }

    return NextResponse.json({
      ok: true,
      data: {
        id,
        name: cleanName,
        size: file.size,
        formattedSize: formatFileSize(file.size),
        type: file.type,
        url: publicUrl,
      },
    })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 },
    )
  }
}
