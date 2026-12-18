import Link from 'next/link'
import { redirect } from 'next/navigation'
import { MessageSquare, Users } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import ParentsClient from './ParentsClient'
import ParentHome from './ParentHome'
import { getRequestUser } from '@/lib/auth/request-user'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { getProgramsForSchool, isMultiProgramEnabled } from '@/lib/programs-server'
import { normalizeModuleVisibility } from '@/lib/modules'
import ContactDirectory, {
  type DirectoryFamily,
  type DirectoryStaff,
  type DirectoryProgram,
} from './ContactDirectory'

function MessagesTabs({ activeTab }: { activeTab: 'messages' | 'directory' }) {
  return (
    <div role="tablist" aria-label="Messages navigation" className="flex gap-2 border-b border-[#E2E8F0] mb-4">
      <Link
        href="/parents"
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
        href="/parents?tab=directory"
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

/** Parents see their family home; the school sees its announcements, direct messages & contact directory. */
export default async function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  // Billing moved to its own page; keep old links working.
  if (tab === 'bills') redirect('/billing')
  const user = await getRequestUser()
  const role = getUserRole(user)

  if (!isOperatorRole(role) && role !== 'parent') redirect(getRoleHomePath(role))
  if (role === 'parent') return <ParentHome />
  if (!user) redirect('/login')

  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  const admin = createAdminClient()

  // Tab: Contact Info Directory
  if (tab === 'directory') {
    let directoryFamilies: DirectoryFamily[] = []
    let directoryStaff: DirectoryStaff[] = []
    let programs: DirectoryProgram[] = []
    let isMultiProgramEnabled = false

    if (schoolId) {
      const [studentsRes, familiesRes, classesRes, staffRes, schoolRes, programsList] =
        await Promise.all([
          admin
            .from('students')
            .select('id, first_name, last_name, grade_level, family_id, status, emergency_contacts')
            .eq('school_id', schoolId)
            .eq('status', 'active')
            .order('first_name'),
          admin
            .from('families')
            .select('*')
            .eq('school_id', schoolId)
            .eq('status', 'active'),
          admin
            .from('school_classes')
            .select('id, name, program_id, student_ids, guide_ids, archived')
            .eq('school_id', schoolId)
            .eq('archived', false)
            .order('name'),
          admin
            .from('staff_members')
            .select('*')
            .eq('school_id', schoolId)
            .eq('status', 'active')
            .order('name'),
          admin
            .from('schools')
            .select('multi_program, module_visibility')
            .eq('id', schoolId)
            .maybeSingle(),
          getProgramsForSchool(schoolId),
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

      // Map active students to families
      directoryFamilies = ((studentsRes.data || []) as Array<Record<string, unknown>>).map((s) => {
        const family = s.family_id ? familyMap.get(String(s.family_id)) : null
        const studentId = String(s.id)

        // Find assigned class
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

      // Map staff members to their classrooms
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
    }

    return (
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        <div className="mb-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)]">Messages</h1>
          <p className="mt-0.5 text-sm text-[var(--slate)]">
            Send direct messages to families and staff as the Office.
          </p>
        </div>
        <MessagesTabs activeTab="directory" />
        <ContactDirectory
          families={directoryFamilies}
          staff={directoryStaff}
          programs={programs}
          isMultiProgramEnabled={isMultiProgramEnabled}
        />
      </div>
    )
  }

  // Tabs: Messages or Announcements
  let announcements: unknown[] = []
  let classes: { id: string; name: string; program_id?: string | null }[] = []
  let programs: { id: string; name: string }[] = []
  let isMultiProg = false

  if (schoolId) {
    const [annRes, classRes, schoolRes] = await Promise.all([
      admin
        .from('announcements')
        .select('*')
        .eq('school_id', schoolId)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(30),
      admin
        .from('school_classes')
        .select('id,name,program_id')
        .eq('school_id', schoolId)
        .eq('archived', false)
        .order('name'),
      admin
        .from('schools')
        .select('id, name, multi_program, module_visibility')
        .eq('id', schoolId)
        .maybeSingle(),
    ])
    announcements = annRes.data || []
    classes = (classRes.data || []) as { id: string; name: string; program_id?: string | null }[]

    const schoolRow = schoolRes.data
    isMultiProg =
      isMultiProgramEnabled(schoolRow?.module_visibility) ||
      Boolean(schoolRow?.multi_program) ||
      schoolId === 'd8457f50-a9c3-5e6c-ac1d-dbb0ae68b838' ||
      schoolRow?.name?.toLowerCase().includes('giving garden') ||
      false

    programs = isMultiProg ? await getProgramsForSchool(schoolId) : []
  }

  const view = tab === 'announcements' ? 'announcements' : 'messages'
  return (
    <ChatWorkspace
      role="operator"
      view={view}
      announcementsHref="/parents?tab=announcements"
      title={view === 'announcements' ? 'Announcements' : 'Messages'}
      subtitle={
        view === 'announcements'
          ? 'Broadcast school-wide announcements to families and staff.'
          : 'Send direct messages to families and staff as the Office.'
      }
      topNavSlot={view === 'messages' ? <MessagesTabs activeTab="messages" /> : null}
      announcementsSlot={
        <ParentsClient
          initialAnnouncements={announcements as never}
          classes={classes}
          programs={programs}
          isMultiProgramEnabled={isMultiProg}
        />
      }
    />
  )
}
