import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import PolicyConsentsClient from './PolicyConsentsClient'

export default async function PolicyConsentsPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))

  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)

  if (!schoolId) {
    return <PolicyConsentsClient families={[]} />
  }

  const [familiesRes, studentsRes, gradesRes] = await Promise.all([
    admin
      .from('families')
      .select('id,name,email,phone,status,policies_consented_at')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .order('name'),
    admin
      .from('students')
      .select('id,first_name,last_name,status,family_id,grade_id,grade_level')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .order('last_name'),
    admin
      .from('school_grades')
      .select('id,name')
      .eq('school_id', schoolId)
      .order('name'),
  ])

  const gradeMap = new Map(
    (gradesRes.data ?? []).map((g: { id: string; name: string }) => [g.id, g.name]),
  )

  const studentsByFamily = new Map<string, Array<{ id: string; name: string; grade: string | null }>>()
  for (const s of (studentsRes.data ?? [])) {
    const entry = studentsByFamily.get(s.family_id) ?? []
    entry.push({
      id: s.id,
      name: `${s.first_name} ${s.last_name}`.trim(),
      grade: s.grade_id ? (gradeMap.get(s.grade_id) ?? s.grade_level ?? null) : (s.grade_level ?? null),
    })
    studentsByFamily.set(s.family_id, entry)
  }

  const families = (familiesRes.data ?? []).map(
    (f: {
      id: string
      name: string
      email: string | null
      phone: string | null
      policies_consented_at: string | null
    }) => ({
      id: f.id,
      name: f.name,
      email: f.email ?? null,
      phone: f.phone ?? null,
      consentedAt: f.policies_consented_at ?? null,
      students: studentsByFamily.get(f.id) ?? [],
    }),
  )

  return <PolicyConsentsClient families={families} />
}
