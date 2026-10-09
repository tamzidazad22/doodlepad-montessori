import { NextRequest, NextResponse } from 'next/server'
import { getClassesContext } from '@/lib/classes-server'
import { isUuid } from '@/lib/curriculum'
export async function GET(req: NextRequest) {
  const context = await getClassesContext()
  if ('error' in context)
    return NextResponse.json({ error: context.error }, { status: context.status })
  const id = req.nextUrl.searchParams.get('id')
  if (!isUuid(id)) return NextResponse.json({ error: 'Choose a class.' }, { status: 400 })
  const { data, error } = await context.db
    .from('school_class_history')
    .select('id,version,state,recorded_at')
    .eq('school_id', context.schoolId)
    .eq('class_id', id)
    .order('version', { ascending: false })
  if (error)
    return NextResponse.json({ error: 'Class history could not be loaded.' }, { status: 503 })
  return NextResponse.json({ history: data || [] })
}
