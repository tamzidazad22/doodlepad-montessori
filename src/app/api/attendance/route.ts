import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
  if (!school) return NextResponse.json({ attendance: [] })

  const { searchParams } = new URL(req.url)
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0]

  const { data } = await supabase
    .from('attendance')
    .select('*, students(first_name, last_name, grade_level)')
    .eq('school_id', school.id)
    .eq('date', date)

  return NextResponse.json({ attendance: data || [] })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
  if (!school) return NextResponse.json({ error: 'No school found' }, { status: 404 })

  const body = await req.json()
  const { records } = body // Array of { student_id, date, status, notes }

  const toUpsert = records.map((r: { student_id: string; date: string; status: string; notes?: string }) => ({
    ...r,
    school_id: school.id,
  }))

  const { data, error } = await supabase
    .from('attendance')
    .upsert(toUpsert, { onConflict: 'student_id,date' })
    .select()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ attendance: data })
}
