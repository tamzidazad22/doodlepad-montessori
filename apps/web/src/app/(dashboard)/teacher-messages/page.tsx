import Link from 'next/link'
import { redirect } from 'next/navigation'
import { MessageSquare, Users } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { teacherFilter } from '@/lib/announcements'
import ParentsClient from '../parents/ParentsClient'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getProgramsForSchool } from '@/lib/programs-server'
import { normalizeModuleVisibility } from '@/lib/modules'
import ContactDirectory, {
  type DirectoryFamily,
  type DirectoryStaff,
  type DirectoryProgram,
} from '../parents/ContactDirectory'

function TeacherMessagesTabs({ activeTab }: { activeTab: 'messages' | 'directory' }) {
  return (
    <div role="tablist" aria-label="Messages navigation" className="flex gap-2 border-b border-[#E2E8F0] mb-4">
      <Link
        href="/teacher-messages"
        role="tab"
        aria-selected={activeTab === 'messages'}
        className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-all ${
          activeTab === 'messages'
            ? 'border-[#10B981] font-bold text-[#0F172A]'
            : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
        }`}
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        Messages
      </Link>
      <Link
        href="/teacher-messages?tab=directory"
        role="tab"
        aria-selected={activeTab === 'directory'}
        className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-all ${
          activeTab === 'directory'
            ? 'border-[#10B981] font-bold text-[#0F172A]'
            : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
        }`}
      >
        <Users className="h-4 w-4" aria-hidden="true" />
        Directory
      </Link>
    </div>
  )
}

/** What the school has announced, and a way to message the families of the classes a teacher teaches. */
export default async function TeacherMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))

  let workspace
  try {
    workspace = await getTeacherWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Your classes could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!workspace.schoolId)
    return (
      <p className="p-8 text-sm text-[var(--slate)]">
        This account is not connected to a school yet. Ask your school operator for a fresh
        invitation link.
      </p>
    )

  // Directory tab
  if (tab === 'directory') {
    const admin = createAdminClient()
    let directoryFamilies: DirectoryFamily[] = []
    let directoryStaff: DirectoryStaff[] = []
    let programs: DirectoryProgram[] = []
    let isMultiProgramEnabled = false

    const [studentsRes, familiesRes, classesRes, staffRes, schoolRes, programsList] =
      await Promise.all([
        admin
          .from('students')
          .select('id, first_name, last_name, grade_level, family_id, status, emergency_contacts')
          .eq('school_id', workspace.schoolId)
          .eq('status', 'active')
          .order('first_name'),
        admin
          .from('families')
          .select('*')
          .eq('school_id', workspace.schoolId)
          .eq('status', 'active'),
        admin
          .from('school_classes')
          .select('id, name, program_id, student_ids, guide_ids, archived')
          .eq('school_id', workspace.schoolId)
          .eq('archived', false)
          .order('name'),
        admin
          .from('staff_members')
          .select('*')
          .eq('school_id', workspace.schoolId)
          .eq('status', 'active')
          .order('name'),
        admin
          .from('schools')
          .select('multi_program, module_visibility')
          .eq('id', workspace.schoolId)
          .maybeSingle(),
        getProgramsForSchool(workspace.schoolId),
      ])

    programs = programsList || []
    const programMap = new Map<string, string>()
    programs.forEach((p) => programMap.set(p.id, p.name))

    const visibility = normalizeModuleVisibility(schoolRes.data?.module_visibility)
    isMultiProgramEnabled = Boolean(
      schoolRes.data?.multi_program || visibility['multi_program.programs_catalog'],
    )

    const classRows = (classesRes.data || []) as Array<{
      id: string
      name: string
      program_id?: string | null
      student_ids?: string[] | null
      guide_ids?: string[] | null
    }>

    const familyMap = new Map<string, Record<string, unknown>>()
    for (const fam of (familiesRes.data || []) as Array<Record<string, unknown>>) {
      if (fam.id) familyMap.set(String(fam.id), fam)
    }

    directoryFamilies = ((studentsRes.data || []) as Array<Record<string, unknown>>).map((s) => {
      const family = s.family_id ? familyMap.get(String(s.family_id)) : null
      const studentId = String(s.id)

      const studentClass = classRows.find(
        (c) => Array.isArray(c.student_ids) && c.student_ids.includes(studentId),
      )
      const programId = studentClass?.program_id || null
      const programName = programId ? programMap.get(programId) || null : null

      const emergencyContacts = Array.isArray(s.emergency_contacts)
        ? (s.emergency_contacts as Array<{ name?: string; phone?: string }>)
        : []
      const emergencyName =
        emergencyContacts[0]?.name ||
        (typeof s.emergency_contact_name === 'string' ? s.emergency_contact_name : null) ||
        null
      const emergencyPhone =
        emergencyContacts[0]?.phone ||
        (typeof s.emergency_contact_phone === 'string' ? s.emergency_contact_phone : null) ||
        null

      return {
        id: family?.id ? String(family.id) : studentId,
        studentId,
        studentName: `${(s.first_name as string) || ''} ${(s.last_name as string) || ''}`.trim() || 'Unnamed student',
        gradeLevel: (s.grade_level as string) || null,
        className: studentClass?.name || null,
        classId: studentClass?.id || null,
        programId,
        programName,
        parentName: (family?.name as string) || 'Primary Contact',
        email: (family?.email as string) || '',
        phone: (family?.phone as string) || null,
        secondaryParentName: (family?.secondary_parent_name as string) || null,
        secondaryEmail: (family?.secondary_parent_email as string) || null,
        secondaryPhone: (family?.secondary_parent_phone as string) || null,
        emergencyContactName: emergencyName,
        emergencyContactPhone: emergencyPhone,
        userId: (family?.user_id as string) || null,
      }
    })

    directoryStaff = ((staffRes.data || []) as Array<Record<string, unknown>>).map((sm) => {
      const staffId = String(sm.id)
      const staffUserId = sm.user_id ? String(sm.user_id) : null

      const assignedClasses = classRows
        .filter((c) => {
          if (!Array.isArray(c.guide_ids)) return false
          return c.guide_ids.includes(staffId) || (staffUserId && c.guide_ids.includes(staffUserId))
        })
        .map((c) => ({
          id: c.id,
          name: c.name,
          programId: c.program_id || null,
          programName: c.program_id ? programMap.get(c.program_id) || null : null,
        }))

      return {
        id: staffId,
        name: (sm.name as string) || (sm.email as string),
        email: (sm.email as string) || '',
        phone: (sm.phone as string) || null,
        role: (sm.role as string) || 'teacher_guide',
        title: (sm.title as string) || null,
        status: (sm.status as string) || 'active',
        classes: assignedClasses,
        userId: staffUserId,
      }
    })

    return (
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        <div className="mb-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)]">Messages</h1>
          <p className="mt-0.5 text-sm text-[var(--slate)]">
            View enrolled families, students, and guides at your school.
          </p>
        </div>
        <TeacherMessagesTabs activeTab="directory" />
        <ContactDirectory
          families={directoryFamilies}
          staff={directoryStaff}
          programs={programs}
          isMultiProgramEnabled={isMultiProgramEnabled}
        />
      </div>
    )
  }

  // Messages tab (default)
  const { data } = await createAdminClient()
    .from('announcements')
    .select('*')
    .eq('school_id', workspace.schoolId)
    .or(teacherFilter(workspace.classes.map((c) => c.id)))
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(30)

  return (
    <ChatWorkspace
      role="teacher_guide"
      title="Messages"
      subtitle="Message the families and students of your classes, and post school announcements."
      topNavSlot={<TeacherMessagesTabs activeTab="messages" />}
      announcementsSlot={
        <ParentsClient
          scope="class"
          initialAnnouncements={(data || []) as never}
          classes={workspace.classes.map((c) => ({ id: c.id, name: c.name }))}
        />
      }
    />
  )
}
