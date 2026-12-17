import Link from 'next/link'
import { redirect } from 'next/navigation'
import { MessageSquare, Megaphone, Users, Mail } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import ParentsClient from './ParentsClient'
import ParentHome from './ParentHome'
import { getRequestUser } from '@/lib/auth/request-user'
import ChatWorkspace from '@/components/messaging/ChatWorkspace'
import { getProgramsForSchool } from '@/lib/programs-server'
import { normalizeModuleVisibility } from '@/lib/modules'
import ContactDirectory, {
  type DirectoryFamily,
  type DirectoryStaff,
  type DirectoryProgram,
} from './ContactDirectory'

function CommunicationTabs({
  activeTab,
}: {
  activeTab: 'messages' | 'announcements' | 'directory'
}) {
  const tabs = [
    { href: '/parents', label: 'Messages', key: 'messages', icon: MessageSquare },
    { href: '/parents?tab=announcements', label: 'Announcements', key: 'announcements', icon: Megaphone },
    { href: '/parents?tab=directory', label: 'Directory', key: 'directory', icon: Users },
    { href: '/newsletters', label: 'Broadcasts', key: 'broadcasts', icon: Mail },
  ]

  return (
    <div
      role="tablist"
      aria-label="Communication sections"
      className="relative flex gap-1 border-b border-[#E2E8F0] mb-6"
    >
      {tabs.map((t) => {
        const Icon = t.icon
        const isActive = activeTab === t.key
        return (
          <Link
            key={t.key}
            href={t.href}
            role="tab"
            aria-selected={isActive}
            className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
              isActive
                ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {t.label}
          </Link>
        )
      })}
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
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)]">Directory</h1>
          <p className="mt-0.5 text-sm text-[var(--slate)]">
            School-wide directory of enrolled families, students, and guides.
          </p>
        </div>
        <CommunicationTabs activeTab="directory" />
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

  if (schoolId) {
    const { data } = await admin
      .from('announcements')
      .select('*')
      .eq('school_id', schoolId)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30)
    announcements = data || []

    const { data: classRows } = await admin
      .from('school_classes')
      .select('id,name,program_id')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name')
    classes = (classRows || []) as { id: string; name: string; program_id?: string | null }[]
    programs = await getProgramsForSchool(schoolId)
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
      topNavSlot={<CommunicationTabs activeTab={view} />}
      announcementsSlot={
        <ParentsClient
          initialAnnouncements={announcements as never}
          classes={classes}
          programs={programs}
        />
      }
    />
  )
}
