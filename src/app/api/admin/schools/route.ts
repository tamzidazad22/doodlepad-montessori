import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requirePlatformAdmin } from '@/lib/admin-access'

// GET — list schools (clients) with their operator and counts. Platform admins only.
export async function GET() {
  const access = await requirePlatformAdmin()
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.status })

  const adminClient = createAdminClient()

  const [{ data: { users } }, schoolsRes, studentsRes, staffRes, familiesRes] = await Promise.all([
    adminClient.auth.admin.listUsers(),
    adminClient.from('schools').select('id, name, philosophy, operator_id, created_at'),
    adminClient.from('students').select('school_id, status'),
    adminClient.from('staff_members').select('school_id'),
    adminClient.from('families').select('school_id'),
  ])

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]))
  const schools = schoolsRes.data ?? []
  const students = studentsRes.data ?? []
  const staff = staffRes.data ?? []
  const families = familiesRes.data ?? []

  const enriched = schools
    .map((s) => ({
      id: s.id,
      name: s.name,
      philosophy: s.philosophy,
      created_at: s.created_at,
      operator_email: emailById.get(s.operator_id) ?? null,
      students: students.filter((st) => st.school_id === s.id).length,
      activeStudents: students.filter((st) => st.school_id === s.id && st.status === 'active').length,
      teachers: staff.filter((t) => t.school_id === s.id).length,
      families: families.filter((f) => f.school_id === s.id).length,
    }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return NextResponse.json({ schools: enriched })
}
