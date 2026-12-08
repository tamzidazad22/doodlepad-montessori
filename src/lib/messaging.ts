// Messaging service layer for the real 1:1 and threaded messaging engine.
// Pure helpers here are shared by the API routes, the chat UI, and unit tests, so they must stay
// free of server-only imports and side effects. Server-side identity and recipient resolution
// lives in messaging-server.ts.

export type ConversationType = 'direct' | 'class' | 'group'

export type ParticipantRole = 'operator' | 'teacher_guide' | 'parent' | 'student'

export interface MessageAttachment {
  name: string
  url: string
  type?: string
  size?: number
  formattedSize?: string
}

export interface MessageReplyPreview {
  id?: string
  sender_name?: string
  body?: string
}

export interface Conversation {
  id: string
  school_id: string
  title: string
  type: ConversationType
  /** Auth user ids of everyone in the thread, stored as text. */
  participant_ids: string[]
  student_id?: string | null
  class_id?: string | null
  last_message_at: string
  created_at: string
  notification_deliveries?: Record<string, string>
}

export interface Message {
  id: string
  conversation_id: string
  sender_id: string
  sender_name: string
  sender_role: string
  body: string
  attachments: MessageAttachment[]
  /** Auth user ids who have read this message. */
  read_by: string[]
  created_at: string
  deleted_at?: string | null
  edited_at?: string | null
  reply_to_id?: string | null
  reply_preview?: MessageReplyPreview | null
  reactions?: Record<string, string[]>
  is_starred?: boolean
}

/** A person who can appear in a thread, used for display and the recipient picker. */
export interface ParticipantSummary {
  id: string
  name: string
  role: ParticipantRole
  /** A short line under the name, e.g. the class or the child this thread is about. */
  subtitle?: string
}

/** A conversation decorated for one viewer: their unread count and who they are talking to. */
export interface ConversationWithMeta extends Conversation {
  unreadCount: number
  lastMessagePreview: string
  /** Everyone in the thread except the viewer, resolved to names where possible. */
  otherParticipants: ParticipantSummary[]
  /** The label to show in the list, usually the other person's name. */
  displayTitle: string
}

export const MESSAGE_BODY_MAX = 5000

export const EMPTY_INBOX_HINTS: Record<ParticipantRole, string> = {
  operator: 'Add staff guides or enroll families to start direct messaging.',
  parent: 'You can message your child’s guide once classes are scheduled.',
  teacher_guide: 'You can message families once students are assigned to your classes.',
  student: 'You can message your guides once classes are set up.',
}

export function getEmptyInboxCopy(role: ParticipantRole, recipientsCount: number): string {
  if (recipientsCount > 0) {
    return 'Start a thread to begin messaging.'
  }
  return EMPTY_INBOX_HINTS[role] ?? 'You can message once your classes are set up.'
}

export function getNewConversationButtonTitle(
  role: ParticipantRole,
  recipientsCount: number,
): string | undefined {
  if (recipientsCount === 0) {
    return role === 'operator'
      ? 'Add staff guides or families to start messaging'
      : 'No recipients available yet'
  }
  return undefined
}

export type MessageValidation =
  | {
      valid: true
      value: {
        conversationId: string
        body: string
        attachments: MessageAttachment[]
        replyToId?: string | null
        replyPreview?: MessageReplyPreview | null
      }
    }
  | { valid: false; errors: string[] }

/** Cleans an attachments array, dropping anything without a usable name and url. */
export function normalizeAttachments(raw: unknown): MessageAttachment[] {
  if (!Array.isArray(raw)) return []
  const out: MessageAttachment[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const a = item as Record<string, unknown>
    const name = typeof a.name === 'string' ? a.name.trim() : ''
    const url = typeof a.url === 'string' ? a.url.trim() : ''
    if (!name || !url) continue
    const att: MessageAttachment = { name, url }
    if (typeof a.type === 'string' && a.type.trim()) att.type = a.type.trim()
    if (typeof a.size === 'number' && Number.isFinite(a.size) && a.size >= 0) att.size = a.size
    if (typeof a.formattedSize === 'string' && a.formattedSize.trim()) att.formattedSize = a.formattedSize.trim()
    out.push(att)
  }
  return out
}

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024 // 25 MB
/** Signed-URL lifetime for message attachments stored in the private bucket (1 year). */
export const MESSAGE_ATTACHMENT_URL_TTL_SECONDS = 60 * 60 * 24 * 365

export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'zip',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'mp3',
  'm4a',
  'wav',
  'ogg',
  'mp4',
  'webm',
  'mov',
]

export const DISALLOWED_ATTACHMENT_EXTENSIONS = [
  'exe',
  'sh',
  'bat',
  'cmd',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'html',
  'htm',
  'php',
  'vbs',
  'ps1',
  'jar',
  'apk',
  'bin',
  'com',
  'scr',
  'msi',
]

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  // Images
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  // Audio
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/x-m4a',
  // Video
  'video/mp4',
  'video/webm',
  'video/quicktime',
]

export function isAllowedAttachmentFile(name: string, mime?: string): boolean {
  const cleanName = (name || '').trim().toLowerCase()
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()! : ''
  if (DISALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
    return false
  }

  const cleanMime = (mime || '').trim().toLowerCase()
  if (
    cleanMime === 'text/html' ||
    cleanMime === 'application/javascript' ||
    cleanMime === 'text/javascript' ||
    cleanMime === 'application/x-msdownload'
  ) {
    return false
  }

  if (ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
    return true
  }

  if (ALLOWED_ATTACHMENT_MIME_TYPES.includes(cleanMime)) {
    return true
  }

  if (
    cleanMime.startsWith('image/') ||
    cleanMime.startsWith('audio/') ||
    cleanMime.startsWith('video/')
  ) {
    return true
  }

  return false
}

export function validateAttachmentFile(file: { name?: string; size?: number; type?: string }):
  | { valid: true }
  | { valid: false; error: string; status: number } {
  if (!file || typeof file.size !== 'number') {
    return { valid: false, error: 'Please choose a file to upload.', status: 400 }
  }
  if (file.size <= 0) {
    return { valid: false, error: 'File is empty.', status: 400 }
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { valid: false, error: 'File size must be under 25 MB.', status: 413 }
  }
  const name = file.name || ''
  const mime = file.type || ''
  if (!isAllowedAttachmentFile(name, mime)) {
    return { valid: false, error: 'File type is not supported or not allowed.', status: 400 }
  }
  return { valid: true }
}

/**
 * Validates and sanitizes an outgoing message payload before it is written. A message needs a
 * target conversation and either a non-empty body or at least one attachment.
 */
export function validateMessagePayload(raw: unknown): MessageValidation {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Message must be a valid object.'] }
  }
  const data = raw as Record<string, unknown>

  const conversationId =
    typeof data.conversationId === 'string'
      ? data.conversationId.trim()
      : typeof data.conversation_id === 'string'
        ? (data.conversation_id as string).trim()
        : ''
  if (!conversationId) {
    errors.push('A conversation is required to send a message.')
  }

  const body = typeof data.body === 'string' ? data.body.trim() : ''
  const attachments = normalizeAttachments(data.attachments)

  if (!body && attachments.length === 0) {
    errors.push('Write a message or add an attachment before sending.')
  }
  if (body.length > MESSAGE_BODY_MAX) {
    errors.push(`A message cannot be longer than ${MESSAGE_BODY_MAX} characters.`)
  }

  const replyToId =
    typeof data.replyToId === 'string'
      ? data.replyToId.trim() || null
      : typeof data.reply_to_id === 'string'
        ? (data.reply_to_id as string).trim() || null
        : null

  const rawPreview = data.replyPreview ?? data.reply_preview
  let replyPreview: MessageReplyPreview | null = null
  if (rawPreview && typeof rawPreview === 'object') {
    const p = rawPreview as Record<string, unknown>
    replyPreview = {
      id: typeof p.id === 'string' ? p.id : undefined,
      sender_name: typeof p.sender_name === 'string' ? p.sender_name : undefined,
      body: typeof p.body === 'string' ? p.body : undefined,
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors }
  }
  return { valid: true, value: { conversationId, body, attachments, replyToId, replyPreview } }
}

/** How many messages in a thread the given user has not read (their own never count). */
export function computeUnreadCount(messages: Message[], userId: string): number {
  if (!Array.isArray(messages) || !userId) return 0
  return messages.reduce((count, m) => {
    if (m.sender_id === userId) return count
    const readBy = Array.isArray(m.read_by) ? m.read_by : []
    return readBy.includes(userId) ? count : count + 1
  }, 0)
}

/** Only the conversations a user belongs to, newest activity first. */
export function filterConversationsForUser<T extends Conversation>(
  conversations: T[],
  userId: string,
): T[] {
  if (!Array.isArray(conversations) || !userId) return []
  return conversations
    .filter((c) => Array.isArray(c.participant_ids) && c.participant_ids.includes(userId))
    .sort(
      (a, b) =>
        new Date(b.last_message_at || b.created_at).getTime() -
        new Date(a.last_message_at || a.created_at).getTime(),
    )
}

/**
 * A short, human-friendly timestamp for a message: the time of day for today, the weekday within
 * the last week, otherwise a day/month (with year when it is not this year).
 */
export function formatMessageTimestamp(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000)
  if (diffDays >= 0 && diffDays < 7) {
    return d.toLocaleDateString('en-GB', { weekday: 'short' })
  }
  const sameYear = d.getFullYear() === now.getFullYear()
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** The newest message in a thread, or null when it is empty. */
export function latestMessage(messages: Message[]): Message | null {
  if (!Array.isArray(messages) || messages.length === 0) return null
  return [...messages].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )[messages.length - 1]
}

/** A one-line preview for a conversation list row. */
export function previewOf(messages: Message[]): string {
  const last = latestMessage(messages)
  if (!last) return 'No messages yet'
  if (last.deleted_at) return 'This message was deleted'
  if (last.body) return last.body.replace(/\s+/g, ' ').trim().slice(0, 120)
  if (last.attachments.length > 0) {
    return last.attachments.length === 1 ? 'Sent an attachment' : 'Sent attachments'
  }
  return ''
}

/**
 * Decorates a conversation for a single viewer: unread count, preview, and the other people in it.
 */
export function decorateConversation(
  conversation: Conversation,
  messages: Message[],
  userId: string,
  directory: Record<string, ParticipantSummary>,
): ConversationWithMeta {
  const otherParticipants = conversation.participant_ids
    .filter((id) => id !== userId)
    .map(
      (id) =>
        directory[id] ?? { id, name: 'School member', role: 'operator' as ParticipantRole },
    )
  const displayTitle =
    conversation.type !== 'direct' && conversation.title
      ? conversation.title
      : otherParticipants.map((p) => p.name).join(', ') || conversation.title || 'Conversation'
  return {
    ...conversation,
    unreadCount: computeUnreadCount(messages, userId),
    lastMessagePreview: previewOf(messages),
    otherParticipants,
    displayTitle,
  }
}

// ---------------------------------------------------------------------------
// Demo data + in-memory fallback
//
// So the chat works smoothly offline, in tests, and before the migration has run, every API route
// seeds this shared store. The ids below double as the identities used by the demo accounts.
// ---------------------------------------------------------------------------

export const DEMO_SCHOOL_ID = 'school_demo'

export const DEMO_PARTICIPANTS: Record<string, ParticipantSummary> = {
  user_guide_elena: {
    id: 'user_guide_elena',
    name: 'Elena Rivera',
    role: 'teacher_guide',
    subtitle: 'Sunflowers guide',
  },
  user_parent_amara: {
    id: 'user_parent_amara',
    name: 'Amara Okafor',
    role: 'parent',
    subtitle: "Maya's parent",
  },
  user_student_maya: {
    id: 'user_student_maya',
    name: 'Maya Okafor',
    role: 'student',
    subtitle: 'Sunflowers',
  },
  user_operator_doodle: {
    id: 'user_operator_doodle',
    name: 'School office',
    role: 'operator',
    subtitle: 'Doodlepad Microschool',
  },
}

export function demoConversations(): Conversation[] {
  return [
    {
      id: 'convo_parent_teacher',
      school_id: DEMO_SCHOOL_ID,
      title: '',
      type: 'direct',
      participant_ids: ['user_parent_amara', 'user_guide_elena'],
      student_id: 'child_maya',
      class_id: 'class_sunflowers',
      last_message_at: '2026-11-21T15:10:00Z',
      created_at: '2026-11-18T09:00:00Z',
    },
    {
      id: 'convo_student_teacher',
      school_id: DEMO_SCHOOL_ID,
      title: '',
      type: 'direct',
      participant_ids: ['user_student_maya', 'user_guide_elena'],
      student_id: 'child_maya',
      class_id: 'class_sunflowers',
      last_message_at: '2026-11-21T13:40:00Z',
      created_at: '2026-11-20T08:30:00Z',
    },
  ]
}

export function demoMessages(): Message[] {
  return [
    {
      id: 'msg_pt_1',
      conversation_id: 'convo_parent_teacher',
      sender_id: 'user_guide_elena',
      sender_name: 'Elena Rivera',
      sender_role: 'teacher_guide',
      body: 'Good morning! Maya mastered her water pouring work today and helped a friend tidy the practical life shelf.',
      attachments: [],
      read_by: ['user_guide_elena', 'user_parent_amara'],
      created_at: '2026-11-21T10:20:00Z',
      deleted_at: null,
      edited_at: null,
      reply_to_id: null,
      reply_preview: null,
      reactions: {},
      is_starred: false,
    },
    {
      id: 'msg_pt_2',
      conversation_id: 'convo_parent_teacher',
      sender_id: 'user_parent_amara',
      sender_name: 'Amara Okafor',
      sender_role: 'parent',
      body: 'That is wonderful to hear. She has been practising pouring her own water at home too!',
      attachments: [],
      read_by: ['user_parent_amara'],
      created_at: '2026-11-21T12:05:00Z',
      deleted_at: null,
      edited_at: null,
      reply_to_id: null,
      reply_preview: null,
      reactions: {},
      is_starred: false,
    },
    {
      id: 'msg_pt_3',
      conversation_id: 'convo_parent_teacher',
      sender_id: 'user_guide_elena',
      sender_name: 'Elena Rivera',
      sender_role: 'teacher_guide',
      body: 'Lovely. We will keep building on it. A quick reminder that Friday is our garden harvest day, so please send Maya in clothes that can get a little muddy.',
      attachments: [],
      read_by: ['user_guide_elena'],
      created_at: '2026-11-21T15:10:00Z',
      deleted_at: null,
      edited_at: null,
      reply_to_id: null,
      reply_preview: null,
      reactions: {},
      is_starred: false,
    },
    {
      id: 'msg_st_1',
      conversation_id: 'convo_student_teacher',
      sender_id: 'user_guide_elena',
      sender_name: 'Elena Rivera',
      sender_role: 'teacher_guide',
      body: 'Hi Maya, I left the new counting beads on your shelf for tomorrow. Have a think about how you want to lay them out.',
      attachments: [],
      read_by: ['user_guide_elena'],
      created_at: '2026-11-21T13:40:00Z',
      deleted_at: null,
      edited_at: null,
      reply_to_id: null,
      reply_preview: null,
      reactions: {},
      is_starred: false,
    },
  ]
}
