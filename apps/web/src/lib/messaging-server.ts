import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getStudentProfile } from '@/lib/student-portal'
import { getParentFamilyIds } from '@/lib/families-server'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { emailConfigured, sendEmail } from '@/lib/email'
import { messageNotificationEmail } from '@/lib/email-templates'
import {
  type Conversation,
  type Message,
  type ParticipantRole,
  type ParticipantSummary,
  DEMO_PARTICIPANTS,
  demoConversations,
  demoMessages,
} from '@/lib/messaging'

/** The signed-in user's messaging identity: who they are in a thread and which school they belong to. */
export interface MessagingIdentity {
  userId: string
  role: ParticipantRole
  schoolId: string | null
  name: string
}

// ---------------------------------------------------------------------------
// Shared in-memory fallback store
//
// Used when the messaging tables are missing (migration not yet run) or unreachable, and in tests.
// Seeded once with demo data so the chat is never empty offline.
// ---------------------------------------------------------------------------

export interface MessageUserState {
  is_starred: boolean
  is_hidden: boolean
}

interface MemoryStore {
  conversations: Conversation[]
  messages: Message[]
  /** Key: `${messageId}:${userId}` */
  userStates: Record<string, MessageUserState>
  notificationDeliveries: Record<string, Record<string, string>>
  seeded: boolean
}

const store: MemoryStore = {
  conversations: [],
  messages: [],
  userStates: {},
  notificationDeliveries: {},
  seeded: false,
}

export function memoryStore(): MemoryStore {
  if (!store.seeded) {
    store.conversations = demoConversations()
    store.messages = demoMessages()
    store.seeded = true
  }
  return store
}

function memoryUserStateKey(messageId: string, userId: string): string {
  return `${messageId}:${userId}`
}

function getMemoryUserState(messageId: string, userId: string): MessageUserState {
  return memoryStore().userStates[memoryUserStateKey(messageId, userId)] ?? {
    is_starred: false,
    is_hidden: false,
  }
}

function setMemoryUserState(
  messageId: string,
  userId: string,
  patch: Partial<MessageUserState>,
): MessageUserState {
  const key = memoryUserStateKey(messageId, userId)
  const existing = memoryStore().userStates[key] ?? { is_starred: false, is_hidden: false }
  const updated = { ...existing, ...patch }
  memoryStore().userStates[key] = updated
  return updated
}

export function toggleMessageReactionInMemory(
  messageId: string,
  emoji: string,
  userId: string,
): Record<string, string[]> {
  const msg = memoryStore().messages.find((m) => m.id === messageId)
  if (!msg) return {}
  const reactions: Record<string, string[]> = { ...(msg.reactions ?? {}) }
  const list = reactions[emoji] ? [...reactions[emoji]] : []
  const idx = list.indexOf(userId)
  if (idx >= 0) {
    list.splice(idx, 1)
    if (list.length === 0) {
      delete reactions[emoji]
    } else {
      reactions[emoji] = list
    }
  } else {
    reactions[emoji] = [...list, userId]
  }
  msg.reactions = reactions
  return reactions
}

export function toggleMessageStarInMemory(messageId: string, userId: string): boolean {
  const messageExists = memoryStore().messages.some((message) => message.id === messageId)
  if (!messageExists) return false
  const isStarred = !getMemoryUserState(messageId, userId).is_starred
  setMemoryUserState(messageId, userId, { is_starred: isStarred })
  return isStarred
}

export function setMessageHiddenInMemory(
  messageId: string,
  userId: string,
  hidden: boolean,
): void {
  const messageExists = memoryStore().messages.some((message) => message.id === messageId)
  if (!messageExists) return
  setMemoryUserState(messageId, userId, { is_hidden: hidden })
}

export function softDeleteMessageInMemory(messageId: string): Message | null {
  const message = memoryStore().messages.find((candidate) => candidate.id === messageId)
  if (!message) return null
  message.deleted_at = new Date().toISOString()
  message.body = 'This message was deleted'
  message.attachments = []
  return message
}

export function editMessageInMemory(messageId: string, body: string): Message | null {
  const message = memoryStore().messages.find((candidate) => candidate.id === messageId)
  if (!message) return null
  message.body = body
  message.edited_at = new Date().toISOString()
  return message
}

export function getUserStatesInMemory(
  userId: string,
  messageIds: string[],
): Record<string, MessageUserState> {
  const states: Record<string, MessageUserState> = {}
  for (const messageId of messageIds) {
    states[messageId] = { ...getMemoryUserState(messageId, userId) }
  }
  return states
}

export function getMemoryNotificationDelivery(conversationId: string, recipientId: string): string | null {
  return memoryStore().notificationDeliveries[conversationId]?.[recipientId] ?? null
}

export function setMemoryNotificationDelivery(
  conversationId: string,
  recipientId: string,
  isoTimestamp: string,
): void {
  const deliveries = memoryStore().notificationDeliveries
  if (!deliveries[conversationId]) {
    deliveries[conversationId] = {}
  }
  deliveries[conversationId][recipientId] = isoTimestamp
}

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

export async function getMessagingIdentity(user: User): Promise<MessagingIdentity> {
  const role = getUserRole(user)
  const admin = createAdminClient()

  if (isOperatorRole(role)) {
    const context = await getPrimarySchoolContextForUser(user, role)
    let schoolId = context.schoolId
    let schoolName = context.schoolName
    if (!schoolId) {
      const { data: school } = await admin
        .from('schools')
        .select('id, name')
        .eq('operator_id', user.id)
        .maybeSingle()
      schoolId = school?.id ?? null
      schoolName = school?.name ?? null
    }
    return {
      userId: user.id,
      role: 'operator',
      schoolId,
      name: schoolName ? `${schoolName.trim()} Office` : 'School Office',
    }
  }

  if (role === 'teacher_guide') {
    try {
      const w = await getTeacherWorkspace(user)
      const { data: staff } = await admin
        .from('staff_members')
        .select('name, email')
        .eq('school_id', w.schoolId ?? '')
        .eq('user_id', user.id)
        .maybeSingle()
      const name =
        staff?.name?.trim() ||
        staff?.email?.split('@')[0] ||
        user.email?.split('@')[0] ||
        'Guide'
      return { userId: user.id, role: 'teacher_guide', schoolId: w.schoolId, name }
    } catch {
      return { userId: user.id, role: 'teacher_guide', schoolId: null, name: 'Guide' }
    }
  }

  if (role === 'parent') {
    const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id).catch(() => []) : []
    if (familyIds.length) {
      const { data: fam } = await admin
        .from('families')
        .select('name, school_id')
        .in('id', familyIds)
        .eq('user_id', user.id)
        .maybeSingle()
      if (fam) {
        return {
          userId: user.id,
          role: 'parent',
          schoolId: fam.school_id,
          name: fam.name?.trim() || user.email?.split('@')[0] || 'Parent',
        }
      }
    }
    return { userId: user.id, role: 'parent', schoolId: null, name: user.email?.split('@')[0] || 'Parent' }
  }

  // student
  const student = await getStudentProfile(user.id)
  return {
    userId: user.id,
    role: 'student',
    schoolId: student?.school_id ?? null,
    name: student ? `${student.first_name} ${student.last_name}`.trim() : 'Student',
  }
}

// ---------------------------------------------------------------------------
// Recipients: who a user can start a new thread with
// ---------------------------------------------------------------------------

export async function getRecipientsForUser(user: User): Promise<ParticipantSummary[]> {
  const role = getUserRole(user)
  const admin = createAdminClient()
  try {
    if (role === 'parent') return await parentRecipients(admin, user)
    if (role === 'teacher_guide') return await teacherRecipients(admin, user)
    if (role === 'student') return await studentRecipients(admin, user)
    if (isOperatorRole(role)) return await operatorRecipients(admin, user)
  } catch {
    // fall through to empty; routes supply demo recipients when nothing resolves
  }
  return []
}

type Admin = ReturnType<typeof createAdminClient>

/** A parent can message the guides of their children's classes and the School Office. */
async function parentRecipients(admin: Admin, user: User): Promise<ParticipantSummary[]> {
  const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id) : []
  if (!familyIds.length) return []
  const { data: kids } = await admin
    .from('students')
    .select('id, school_id, first_name')
    .in('family_id', familyIds)
    .eq('status', 'active')
  if (!kids?.length) return []
  const schoolIds = Array.from(
    new Set(kids.map((k) => k.school_id).filter((x): x is string => Boolean(x))),
  )
  const kidIds = new Set(kids.map((k) => k.id))

  const officeRecipients: ParticipantSummary[] = []
  if (schoolIds.length) {
    const { data: schools } = await admin
      .from('schools')
      .select('id, name, operator_id')
      .in('id', schoolIds)
    for (const school of schools ?? []) {
      if (school.operator_id && school.operator_id !== user.id) {
        officeRecipients.push({
          id: school.operator_id,
          name: `${school.name ? school.name.trim() : 'School'} Office`,
          role: 'operator',
          subtitle: 'School Office',
        })
      }
    }
  }

  const { data: classes } = await admin
    .from('school_classes')
    .select('id, name, student_ids, guide_ids')
    .in('school_id', schoolIds)
    .eq('archived', false)
  const guideIds = new Set<string>()
  for (const c of classes ?? []) {
    if ((c.student_ids ?? []).some((id: string) => kidIds.has(id))) {
      for (const g of c.guide_ids ?? []) guideIds.add(g)
    }
  }

  let staffRecipients: ParticipantSummary[] = []
  if (guideIds.size) {
    const { data: staff } = await admin
      .from('staff_members')
      .select('id, name, email, user_id')
      .in('id', [...guideIds])
      .eq('status', 'active')
    staffRecipients = (staff ?? [])
      .filter((s) => s.user_id && s.user_id !== user.id)
      .map((s) => ({
        id: s.user_id as string,
        name: s.name?.trim() || s.email?.split('@')[0] || 'Guide',
        role: 'teacher_guide' as ParticipantRole,
        subtitle: 'Your child’s guide',
      }))
  }

  return dedupeById([...officeRecipients, ...staffRecipients])
}

/** A guide can message the parents and students of their classes, and the School Office. */
async function teacherRecipients(admin: Admin, user: User): Promise<ParticipantSummary[]> {
  const w = await getTeacherWorkspace(user)
  if (!w.schoolId) return []

  const officeRecipients: ParticipantSummary[] = []
  const { data: school } = await admin
    .from('schools')
    .select('id, name, operator_id')
    .eq('id', w.schoolId)
    .maybeSingle()
  if (school?.operator_id && school.operator_id !== user.id) {
    officeRecipients.push({
      id: school.operator_id,
      name: `${school.name ? school.name.trim() : 'School'} Office`,
      role: 'operator',
      subtitle: 'School Office',
    })
  }

  const studentIds = Array.from(new Set(w.classes.flatMap((c) => c.student_ids ?? [])))
  if (!studentIds.length) return officeRecipients

  const { data: students } = await admin
    .from('students')
    .select('id, first_name, last_name, family_id')
    .in('id', studentIds)
    .eq('status', 'active')
  if (!students?.length) return officeRecipients

  const familyIds = Array.from(
    new Set(students.map((s) => s.family_id).filter((x): x is string => Boolean(x))),
  )
  const { data: families } = familyIds.length
    ? await admin.from('families').select('id, name, user_id').in('id', familyIds)
    : { data: [] as Array<{ id: string; name: string; user_id: string | null }> }
  const familyById = new Map((families ?? []).map((f) => [f.id, f]))

  const { data: accounts } = await admin
    .from('student_accounts')
    .select('student_id, user_id')
    .in('student_id', studentIds)
  const accountByStudent = new Map((accounts ?? []).map((a) => [a.student_id, a.user_id]))

  const recipients: ParticipantSummary[] = []
  for (const s of students) {
    const childName = `${s.first_name} ${s.last_name}`.trim()
    const fam = s.family_id ? familyById.get(s.family_id) : undefined
    if (fam?.user_id && fam.user_id !== user.id) {
      recipients.push({
        id: fam.user_id,
        name: fam.name?.trim() || `${childName}’s parent`,
        role: 'parent',
        subtitle: `${s.first_name}’s parent`,
      })
    }
    const studentUserId = accountByStudent.get(s.id)
    if (studentUserId && studentUserId !== user.id) {
      recipients.push({
        id: studentUserId,
        name: childName,
        role: 'student',
        subtitle: 'Student',
      })
    }
  }
  return dedupeById([...officeRecipients, ...recipients])
}

/** A student can message the guides of their classes. */
async function studentRecipients(admin: Admin, user: User): Promise<ParticipantSummary[]> {
  const student = await getStudentProfile(user.id)
  if (!student) return []
  const { data: classes } = await admin
    .from('school_classes')
    .select('guide_ids, student_ids')
    .eq('school_id', student.school_id)
    .eq('archived', false)
  const guideIds = new Set<string>()
  for (const c of classes ?? []) {
    if ((c.student_ids ?? []).includes(student.id)) {
      for (const g of c.guide_ids ?? []) guideIds.add(g)
    }
  }
  if (!guideIds.size) return []
  const { data: staff } = await admin
    .from('staff_members')
    .select('name, email, user_id')
    .in('id', [...guideIds])
    .eq('status', 'active')
  return dedupeById(
    (staff ?? [])
      .filter((s) => s.user_id && s.user_id !== user.id)
      .map((s) => ({
        id: s.user_id as string,
        name: s.name?.trim() || s.email?.split('@')[0] || 'Guide',
        role: 'teacher_guide' as ParticipantRole,
        subtitle: 'Your guide',
      })),
  )
}

/** An operator can message their guides and families. */
async function operatorRecipients(admin: Admin, user: User): Promise<ParticipantSummary[]> {
  const context = await getPrimarySchoolContextForUser(user, 'operator')
  let schoolId = context.schoolId
  if (!schoolId) {
    const { data: school } = await admin
      .from('schools')
      .select('id')
      .eq('operator_id', user.id)
      .maybeSingle()
    schoolId = school?.id ?? null
  }
  if (!schoolId) return []

  const { data: staff } = await admin
    .from('staff_members')
    .select('id, name, email, user_id')
    .eq('school_id', schoolId)
    .eq('status', 'active')

  const { data: families } = await admin
    .from('families')
    .select('id, name, email, user_id')
    .eq('school_id', schoolId)

  const unlinkedStaff = (staff ?? []).filter((s) => !s.user_id && s.email)
  const unlinkedFamilies = (families ?? []).filter((f) => !f.user_id && f.email)
  if (unlinkedStaff.length || unlinkedFamilies.length) {
    try {
      const emailMap = new Map<string, string>()
      for (let page = 1; page <= 5; page++) {
        const { data: userData, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
        if (error || !userData?.users?.length) break
        for (const u of userData.users) {
          if (u.email && u.id) {
            emailMap.set(u.email.trim().toLowerCase(), u.id)
          }
        }
        if (userData.users.length < 200) break
      }
      for (const s of unlinkedStaff) {
        const matchedUserId = s.email ? emailMap.get(s.email.trim().toLowerCase()) : undefined
        if (matchedUserId) {
          s.user_id = matchedUserId
          await admin.from('staff_members').update({ user_id: matchedUserId }).eq('id', s.id)
        }
      }
      for (const f of unlinkedFamilies) {
        const matchedUserId = f.email ? emailMap.get(f.email.trim().toLowerCase()) : undefined
        if (matchedUserId) {
          f.user_id = matchedUserId
          await admin.from('families').update({ user_id: matchedUserId }).eq('id', f.id)
        }
      }
    } catch {
      // ignore auth check failures gracefully
    }
  }

  const staffRecipients = (staff ?? [])
    .filter((s) => s.user_id && s.user_id !== user.id)
    .map((s) => ({
      id: s.user_id as string,
      name: s.name?.trim() || s.email?.split('@')[0] || 'Guide',
      role: 'teacher_guide' as ParticipantRole,
      subtitle: 'Guide',
    }))

  const familyRecipients = (families ?? [])
    .filter((f) => f.user_id && f.user_id !== user.id)
    .map((f) => ({
      id: f.user_id as string,
      name: f.name?.trim() || 'Parent',
      role: 'parent' as ParticipantRole,
      subtitle: 'Family',
    }))

  return dedupeById([...staffRecipients, ...familyRecipients])
}

// ---------------------------------------------------------------------------
// Resolve names for arbitrary participant ids (for decorating conversations)
// ---------------------------------------------------------------------------

export async function resolveParticipants(
  ids: string[],
): Promise<Record<string, ParticipantSummary>> {
  const directory: Record<string, ParticipantSummary> = { ...DEMO_PARTICIPANTS }
  const unknown = Array.from(new Set(ids)).filter((id) => id && !directory[id])
  if (!unknown.length) return directory
  const admin = createAdminClient()

  try {
    const [{ data: staff }, { data: families }, { data: accounts }, { data: schools }] = await Promise.all([
      admin.from('staff_members').select('user_id, name, email').in('user_id', unknown),
      admin.from('families').select('user_id, name').in('user_id', unknown),
      admin.from('student_accounts').select('user_id, student_id').in('user_id', unknown),
      admin.from('schools').select('operator_id, name').in('operator_id', unknown),
    ])

    for (const sch of schools ?? []) {
      if (sch.operator_id) {
        directory[sch.operator_id] = {
          id: sch.operator_id,
          name: sch.name ? `${sch.name.trim()} Office` : 'School Office',
          role: 'operator',
        }
      }
    }

    for (const s of staff ?? []) {
      if (s.user_id && !directory[s.user_id]) {
        directory[s.user_id] = {
          id: s.user_id,
          name: s.name?.trim() || s.email?.split('@')[0] || 'Guide',
          role: 'teacher_guide',
        }
      }
    }
    for (const f of families ?? []) {
      if (f.user_id && !directory[f.user_id]) {
        directory[f.user_id] = { id: f.user_id, name: f.name?.trim() || 'Parent', role: 'parent' }
      }
    }
    const accStudentIds = (accounts ?? []).map((a) => a.student_id).filter(Boolean)
    if (accStudentIds.length) {
      const { data: students } = await admin
        .from('students')
        .select('id, first_name, last_name')
        .in('id', accStudentIds)
      const studentById = new Map((students ?? []).map((st) => [st.id, st]))
      for (const a of accounts ?? []) {
        const st = studentById.get(a.student_id)
        if (a.user_id && st && !directory[a.user_id]) {
          directory[a.user_id] = {
            id: a.user_id,
            name: `${st.first_name} ${st.last_name}`.trim(),
            role: 'student',
          }
        }
      }
    }
  } catch {
    // leave demo directory in place
  }
  return directory
}

function dedupeById(list: ParticipantSummary[]): ParticipantSummary[] {
  const seen = new Set<string>()
  const out: ParticipantSummary[] = []
  for (const item of list) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
  }
  return out
}

export function buildMessageNotificationUrl(origin: string, role: string, conversationId: string): string {
  const base = (origin || '').replace(/\/+$/, '')
  const id = encodeURIComponent(conversationId)
  switch (role) {
    case 'parent':
      return `${base}/parents/messages?conversationId=${id}`
    case 'teacher_guide':
      return `${base}/teacher-messages?conversationId=${id}`
    case 'student':
      return `${base}/student-messages?conversationId=${id}`
    case 'operator':
      return `${base}/parents?tab=messages&conversationId=${id}`
    default:
      return `${base}/parents/messages?conversationId=${id}`
  }
}

export function formatMessageSnippet(
  body?: string | null,
  attachments?: Array<{ name?: string }>,
): string {
  const trimmed = typeof body === 'string' ? body.trim() : ''
  if (trimmed) {
    if (trimmed.length > 280) {
      return `${trimmed.slice(0, 280)}…`
    }
    return trimmed
  }
  if (Array.isArray(attachments) && attachments.length > 0) {
    const first = attachments[0]?.name?.trim() || 'Attachment'
    if (attachments.length > 1) {
      return `Sent ${attachments.length} attachments: ${first}`
    }
    return `Sent an attachment: ${first}`
  }
  return 'Sent a message'
}

export const MESSAGE_NOTIFICATION_COOLDOWN_MINUTES = 15
export const MESSAGE_NOTIFICATION_COOLDOWN_MS = MESSAGE_NOTIFICATION_COOLDOWN_MINUTES * 60 * 1000

export function isNotificationThrottled(
  lastNotifiedAt: string | null | undefined,
  cooldownMs: number = MESSAGE_NOTIFICATION_COOLDOWN_MS,
  now: number = Date.now(),
): boolean {
  if (!lastNotifiedAt) return false
  const timestamp = new Date(lastNotifiedAt).getTime()
  if (Number.isNaN(timestamp)) return false
  return (now - timestamp) < cooldownMs
}

export async function notifyConversationParticipantsOfMessage(params: {
  origin: string
  conversation: Conversation
  message: Message
  senderUserId: string
  cooldownMs?: number
  now?: number
}): Promise<{ sent: number; skipped: number; throttled: number }> {
  if (!emailConfigured()) {
    return { sent: 0, skipped: 0, throttled: 0 }
  }

  const participantIds = Array.isArray(params.conversation?.participant_ids)
    ? params.conversation.participant_ids
    : []
  const recipientIds = participantIds.filter((id) => id && id !== params.senderUserId)
  if (recipientIds.length === 0) {
    return { sent: 0, skipped: 0, throttled: 0 }
  }

  const admin = createAdminClient()
  let school: { id: string; name: string | null; logo_url?: string | null; contact_email?: string | null } | null = null
  if (params.conversation?.school_id) {
    try {
      const { data } = await admin
        .from('schools')
        .select('id, name, logo_url, contact_email')
        .eq('id', params.conversation.school_id)
        .maybeSingle()
      school = data
    } catch {
      school = null
    }
  }

  const schoolName = school?.name?.trim() || 'Your school'
  const logoUrl = school?.logo_url ?? null

  let sent = 0
  let skipped = 0
  let throttled = 0

  const cooldownMs = params.cooldownMs ?? MESSAGE_NOTIFICATION_COOLDOWN_MS
  const now = params.now ?? Date.now()

  for (const recipientId of recipientIds) {
    try {
      const lastNotifiedAt =
        params.conversation?.notification_deliveries?.[recipientId] ??
        getMemoryNotificationDelivery(params.conversation.id, recipientId)

      if (isNotificationThrottled(lastNotifiedAt, cooldownMs, now)) {
        throttled++
        continue
      }

      let recipientEmail: string | null = null
      let role: string = 'parent'

      let authUser: User | null = null
      try {
        const { data: authData } = await admin.auth.admin.getUserById(recipientId)
        authUser = authData?.user ?? null
      } catch {
        authUser = null
      }

      if (authUser?.email) {
        recipientEmail = authUser.email
        role = getUserRole(authUser)
      }

      // Also check if role is found from getUserRole(user). If auth user not found or no email, check families, staff_members, schools.
      if (!recipientEmail || role === 'operator') {
        try {
          const { data: fam } = await admin
            .from('families')
            .select('email')
            .eq('user_id', recipientId)
            .maybeSingle()
          if (fam) {
            role = 'parent'
            if (!recipientEmail && fam.email) recipientEmail = fam.email
          }
        } catch {}

        if (!recipientEmail || role === 'operator') {
          try {
            const { data: staff } = await admin
              .from('staff_members')
              .select('email')
              .eq('user_id', recipientId)
              .maybeSingle()
            if (staff) {
              role = 'teacher_guide'
              if (!recipientEmail && staff.email) recipientEmail = staff.email
            }
          } catch {}
        }

        if (!recipientEmail) {
          try {
            const { data: sch } = await admin
              .from('schools')
              .select('contact_email')
              .eq('operator_id', recipientId)
              .maybeSingle()
            if (sch) {
              role = 'operator'
              if (sch.contact_email) recipientEmail = sch.contact_email
            }
          } catch {}
        }

        if (!recipientEmail || role === 'operator') {
          try {
            const { data: acc } = await admin
              .from('student_accounts')
              .select('student_id')
              .eq('user_id', recipientId)
              .maybeSingle()
            if (acc) {
              role = 'student'
            }
          } catch {}
        }
      }

      if (!recipientEmail || !recipientEmail.trim() || !recipientEmail.includes('@')) {
        skipped++
        continue
      }

      const url = buildMessageNotificationUrl(params.origin, role, params.conversation.id)
      const messageSnippet = formatMessageSnippet(params.message.body, params.message.attachments)
      const email = messageNotificationEmail({
        schoolName,
        senderName: params.message.sender_name || 'Someone',
        messageSnippet,
        url,
        logoUrl,
      })

      const result = await sendEmail({
        to: recipientEmail.trim(),
        replyTo: school?.contact_email ?? undefined,
        ...email,
      })

      if (result.sent) {
        sent++
        const timestamp = new Date(now).toISOString()
        setMemoryNotificationDelivery(params.conversation.id, recipientId, timestamp)
        try {
          const existing = params.conversation.notification_deliveries || {}
          const updated = { ...existing, [recipientId]: timestamp }
          params.conversation.notification_deliveries = updated
          await admin.from('conversations').update({ notification_deliveries: updated }).eq('id', params.conversation.id)
        } catch {
          // Safe fallback if column not present yet or offline
        }
      } else {
        skipped++
      }
    } catch (err) {
      console.error(`Failed to send message notification to recipient ${recipientId}:`, err)
      skipped++
    }
  }

  return { sent, skipped, throttled }
}

export { type Conversation, type Message }
