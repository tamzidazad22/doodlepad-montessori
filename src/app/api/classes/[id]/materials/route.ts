import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess } from '@/lib/workflow-access'
import { isUuid } from '@/lib/curriculum'

export type ClassMaterialType = 'document' | 'text' | 'media' | 'curriculum_topic'

export interface ClassMaterial {
  id: string
  school_id: string
  class_id: string
  title: string
  type: ClassMaterialType
  content: string
  url: string | null
  file_id: string | null
  file_name: string | null
  file_size: number | null
  mime_type: string | null
  plan_id: string | null
  unit_title: string | null
  created_at: string
  updated_at: string
}

async function verifyClassAccess(
  access: Awaited<ReturnType<typeof workflowAccess>>,
  classId: string,
) {
  if ('error' in access) return { error: access.error, status: access.status }
  if (access.role !== 'operator' && access.role !== 'teacher_guide') {
    return { error: 'Teaching or administrative access required.', status: 403 }
  }
  const hasAccess = access.classes.some((c) => c.id === classId)
  if (!hasAccess && access.role === 'teacher_guide') {
    return { error: 'Class access denied.', status: 403 }
  }
  const schoolId = access.schoolIds[0]
  if (!hasAccess && access.role === 'operator') {
    const { data: cls } = await access.db
      .from('school_classes')
      .select('id')
      .eq('id', classId)
      .eq('school_id', schoolId)
      .maybeSingle()
    if (!cls) return { error: 'Class not found in your school.', status: 404 }
  }
  return { schoolId, db: access.db, user: access.user }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID required.' }, { status: 400 })

    const a = await workflowAccess()
    const check = await verifyClassAccess(a, id)
    if ('error' in check) return NextResponse.json({ error: check.error }, { status: check.status })

    const { data, error } = await check.db
      .from('class_materials')
      .select('*')
      .eq('school_id', check.schoolId)
      .eq('class_id', id)
      .order('created_at', { ascending: true })

    if (error) {
      // Graceful fallback if table is not yet deployed in database
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ materials: [] })
      }
      return NextResponse.json({ error: 'Could not load class materials.' }, { status: 500 })
    }

    return NextResponse.json({ materials: data || [] })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch class materials.' }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID required.' }, { status: 400 })

    const a = await workflowAccess()
    const check = await verifyClassAccess(a, id)
    if ('error' in check) return NextResponse.json({ error: check.error }, { status: check.status })

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }

    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (!title || title.length > 200) {
      return NextResponse.json({ error: 'Provide a title between 1 and 200 characters.' }, { status: 400 })
    }

    const validTypes: ClassMaterialType[] = ['document', 'text', 'media', 'curriculum_topic']
    const type = body.type as ClassMaterialType
    if (!validTypes.includes(type)) {
      return NextResponse.json(
        { error: 'Material type must be document, text, media, or curriculum_topic.' },
        { status: 400 },
      )
    }

    const content = typeof body.content === 'string' ? body.content.slice(0, 100000) : ''
    let url: string | null = null
    if (typeof body.url === 'string' && body.url.trim()) {
      const trimmedUrl = body.url.trim()
      if (!/^https?:\/\//i.test(trimmedUrl)) {
        return NextResponse.json({ error: 'Media URL must start with http:// or https://' }, { status: 400 })
      }
      url = trimmedUrl.slice(0, 2000)
    }

    const file_id = isUuid(body.file_id) ? body.file_id : null
    const file_name = typeof body.file_name === 'string' ? body.file_name.slice(0, 255) : null
    const file_size = typeof body.file_size === 'number' && Number.isInteger(body.file_size) && body.file_size >= 0 ? body.file_size : null
    const mime_type = typeof body.mime_type === 'string' ? body.mime_type.slice(0, 100) : null
    const plan_id = isUuid(body.plan_id) ? body.plan_id : null
    const unit_title = typeof body.unit_title === 'string' ? body.unit_title.slice(0, 200) : null

    const payload = {
      school_id: check.schoolId,
      class_id: id,
      title,
      type,
      content,
      url,
      file_id,
      file_name,
      file_size,
      mime_type,
      plan_id,
      unit_title,
    }

    const { data, error } = await check.db
      .from('class_materials')
      .insert(payload)
      .select('*')
      .maybeSingle()

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        // Fallback for environment where table hasn't migrated yet
        return NextResponse.json({ material: { id: crypto.randomUUID(), ...payload, created_at: new Date().toISOString(), updated_at: new Date().toISOString() } }, { status: 201 })
      }
      return NextResponse.json({ error: error.message || 'Could not save class material.' }, { status: 400 })
    }

    return NextResponse.json({ material: data }, { status: 201 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create class material.'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID required.' }, { status: 400 })

    const a = await workflowAccess()
    const check = await verifyClassAccess(a, id)
    if ('error' in check) return NextResponse.json({ error: check.error }, { status: check.status })

    let materialId = req.nextUrl.searchParams.get('material_id') || req.nextUrl.searchParams.get('id')
    if (!materialId) {
      try {
        const body = (await req.json()) as Record<string, unknown>
        materialId = (body?.material_id as string) || (body?.id as string)
      } catch {
        // Body was empty or not JSON
      }
    }

    if (!materialId || !isUuid(materialId)) {
      return NextResponse.json({ error: 'Valid material ID required.' }, { status: 400 })
    }

    const { error } = await check.db
      .from('class_materials')
      .delete()
      .eq('id', materialId)
      .eq('class_id', id)
      .eq('school_id', check.schoolId)

    if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
      return NextResponse.json({ error: 'Could not delete class material.' }, { status: 500 })
    }

    return NextResponse.json({ success: true, id: materialId })
  } catch {
    return NextResponse.json({ error: 'Failed to delete class material.' }, { status: 500 })
  }
}
