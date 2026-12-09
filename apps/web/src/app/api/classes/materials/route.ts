import { NextRequest, NextResponse } from 'next/server'
import { GET as getById, POST as postById, DELETE as deleteById } from '../[id]/materials/route'

export async function GET(req: NextRequest) {
  const classId = req.nextUrl.searchParams.get('class_id')
  if (!classId) return NextResponse.json({ error: 'class_id query parameter required.' }, { status: 400 })
  return getById(req, { params: Promise.resolve({ id: classId }) })
}

export async function POST(req: NextRequest) {
  try {
    const clone = req.clone()
    const body = (await clone.json()) as Record<string, unknown>
    const classId = (body?.class_id as string) || req.nextUrl.searchParams.get('class_id')
    if (!classId) return NextResponse.json({ error: 'class_id is required.' }, { status: 400 })
    return postById(req, { params: Promise.resolve({ id: classId }) })
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest) {
  const classId = req.nextUrl.searchParams.get('class_id')
  if (!classId) return NextResponse.json({ error: 'class_id parameter required.' }, { status: 400 })
  return deleteById(req, { params: Promise.resolve({ id: classId }) })
}
