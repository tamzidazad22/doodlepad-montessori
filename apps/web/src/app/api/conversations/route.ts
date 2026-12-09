import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  type Conversation,
  type Message,
  decorateConversation,
  filterConversationsForUser,
} from '@/lib/messaging'
import {
  getMessagingIdentity,
  getRecipientsForUser,
  memoryStore,
  resolveParticipants,
} from '@/lib/messaging-server'

/** Loads the conversations a user belongs to, from the database with an in-memory fallback. */
async function loadConversations(userId: string): Promise<{ conversations: Conversation[]; fromDb: boolean }> {
  const admin = createAdminClient()
  try {
    const { data, error } = await admin
      .from('conversations')
      .select('*')
      .contains('participant_ids', [userId])
      .order('last_message_at', { ascending: false })
      .limit(200)
    if (error) throw error
    return { conversations: (data || []) as Conversation[], fromDb: true }
  } catch {
    return { conversations: filterConversationsForUser(memoryStore().conversations, userId), fromDb: false }
  }
}

async function loadMessagesFor(conversationIds: string[]): Promise<Message[]> {
  if (!conversationIds.length) return []
  const admin = createAdminClient()
  try {
    const { data, error } = await admin
      .from('messages')
      .select('*')
      .in('conversation_id', conversationIds)
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data || []) as Message[]
  } catch {
    return memoryStore().messages.filter((m) => conversationIds.includes(m.conversation_id))
  }
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in to view your messages.' }, { status: 401 })
  }

  const identity = await getMessagingIdentity(user)
  const { conversations } = await loadConversations(user.id)
  const sorted = filterConversationsForUser(conversations, user.id)
  const messages = await loadMessagesFor(sorted.map((c) => c.id))

  const participantIds = Array.from(new Set(sorted.flatMap((c) => c.participant_ids)))
  const directory = await resolveParticipants(participantIds)

  const decorated = sorted.map((c) =>
    decorateConversation(
      c,
      messages.filter((m) => m.conversation_id === c.id),
      user.id,
      directory,
    ),
  )

  const recipients = await getRecipientsForUser(user)

  return NextResponse.json({
    conversations: decorated,
    recipients,
    me: { id: identity.userId, name: identity.name, role: identity.role },
  })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in to start a conversation.' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const recipientId = typeof body?.recipientId === 'string' ? body.recipientId.trim() : ''
  if (!recipientId) {
    return NextResponse.json({ error: 'Choose who you want to message.' }, { status: 400 })
  }
  if (recipientId === user.id) {
    return NextResponse.json({ error: 'You cannot start a conversation with yourself.' }, { status: 400 })
  }

  const identity = await getMessagingIdentity(user)

  // Only let a user open a thread with a recipient they are actually allowed to reach.
  const recipients = await getRecipientsForUser(user)
  const recipient = recipients.find((r) => r.id === recipientId)
  if (!recipient && recipients.length > 0) {
    return NextResponse.json({ error: 'You cannot message this person.' }, { status: 403 })
  }

  const participantIds = Array.from(new Set([user.id, recipientId]))
  const firstBody = typeof body?.body === 'string' ? body.body.trim() : ''
  const studentId = typeof body?.studentId === 'string' ? body.studentId.trim() || null : null
  const classId = typeof body?.classId === 'string' ? body.classId.trim() || null : null
  const nowIso = new Date().toISOString()
  const admin = createAdminClient()

  // Reuse an existing 1:1 thread with the same two people rather than making a duplicate.
  const existing = await findDirectConversation(admin, participantIds)
  if (existing) {
    return NextResponse.json({ ok: true, conversation: existing, reused: true })
  }

  const conversation: Conversation = {
    id: crypto.randomUUID(),
    school_id: identity.schoolId || '',
    title: recipient?.name ? '' : typeof body?.title === 'string' ? body.title.trim() : '',
    type: 'direct',
    participant_ids: participantIds,
    student_id: studentId,
    class_id: classId,
    last_message_at: nowIso,
    created_at: nowIso,
  }

  let persisted = false
  try {
    const { data, error } = await admin
      .from('conversations')
      .insert({
        id: conversation.id,
        school_id: conversation.school_id || null,
        title: conversation.title,
        type: conversation.type,
        participant_ids: conversation.participant_ids,
        student_id: conversation.student_id,
        class_id: conversation.class_id,
        last_message_at: conversation.last_message_at,
        created_at: conversation.created_at,
      })
      .select('*')
      .maybeSingle()
    if (error) throw error
    if (data) {
      Object.assign(conversation, data)
      persisted = true
    }
  } catch {
    memoryStore().conversations.unshift(conversation)
  }

  if (firstBody) {
    const message: Message = {
      id: crypto.randomUUID(),
      conversation_id: conversation.id,
      sender_id: user.id,
      sender_name: identity.name,
      sender_role: identity.role,
      body: firstBody,
      attachments: [],
      read_by: [user.id],
      created_at: nowIso,
    }
    try {
      if (!persisted) throw new Error('fallback')
      await admin.from('messages').insert({ ...message })
    } catch {
      memoryStore().messages.push(message)
    }
  }

  const directory = await resolveParticipants(participantIds)
  const decorated = decorateConversation(conversation, [], user.id, directory)
  return NextResponse.json({ ok: true, conversation: decorated })
}

async function findDirectConversation(
  admin: ReturnType<typeof createAdminClient>,
  participantIds: string[],
): Promise<Conversation | null> {
  const sorted = [...participantIds].sort()
  const matches = (c: Conversation) =>
    c.type === 'direct' &&
    c.participant_ids.length === sorted.length &&
    [...c.participant_ids].sort().every((id, i) => id === sorted[i])
  try {
    const { data, error } = await admin
      .from('conversations')
      .select('*')
      .contains('participant_ids', participantIds)
      .eq('type', 'direct')
    if (error) throw error
    const found = ((data || []) as Conversation[]).find(matches)
    if (found) return found
  } catch {
    const found = memoryStore().conversations.find(matches)
    if (found) return found
  }
  return null
}
