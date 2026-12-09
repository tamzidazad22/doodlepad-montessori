import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatFileSize } from '@/lib/rich-content'
import {
  MAX_ATTACHMENT_BYTES,
  MESSAGE_ATTACHMENT_URL_TTL_SECONDS,
  isAllowedAttachmentFile,
} from '@/lib/messaging'

const ATTACHMENT_BUCKET = 'learning-resources'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { ok: false, error: 'Sign in to upload attachments.' },
        { status: 401 },
      )
    }

    const form = await req.formData().catch(() => null)
    if (!form) {
      return NextResponse.json(
        { ok: false, error: 'Multipart form data required.' },
        { status: 400 },
      )
    }

    const file = form.get('file')
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Please choose a file to upload.' },
        { status: 400 },
      )
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'File size must be under 25 MB.' },
        { status: 413 },
      )
    }

    const cleanName =
      file.name.replace(/[\x00-\x1f/\\]/g, '').slice(0, 200) || 'attachment'

    if (!isAllowedAttachmentFile(cleanName, file.type)) {
      return NextResponse.json(
        { ok: false, error: 'File type is not supported or not allowed.' },
        { status: 400 },
      )
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const mime = file.type || 'application/octet-stream'
    const storagePath = `messages/${user.id}/${randomUUID()}/${cleanName}`

    let publicUrl = ''
    try {
      const admin = createAdminClient()
      const { error: uploadError } = await admin.storage
        .from(ATTACHMENT_BUCKET)
        .upload(storagePath, buffer, {
          contentType: mime,
          upsert: false,
        })

      if (!uploadError) {
        // The learning-resources bucket is private, so a public URL would 400.
        const { data } = await admin.storage
          .from(ATTACHMENT_BUCKET)
          .createSignedUrl(storagePath, MESSAGE_ATTACHMENT_URL_TTL_SECONDS)
        publicUrl = data?.signedUrl || ''
      }
    } catch {
      // Storage fallback handled below
    }

    if (!publicUrl) {
      const base64 = buffer.toString('base64')
      publicUrl = `data:${mime};base64,${base64}`
    }

    return NextResponse.json({
      ok: true,
      attachment: {
        name: cleanName,
        url: publicUrl,
        type: mime,
        size: file.size,
        formattedSize: formatFileSize(file.size),
      },
    })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Upload failed.' },
      { status: 500 },
    )
  }
}
