import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type Conversation, type Message, validateMessagePayload } from '@/lib/messaging'
import { getMessagingIdentity, memoryStore } from '@/lib/messaging-server'

/** Loads one conversation, from the database with an in-memory fallback. */
async function loadConversation(id: string): Promise<Conversation | null> {
  const admin = createAdminClient()
  try {
    const { data, error } = await admin.from('conversations').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    if (data) return data as Conversation
  } catch {
    // fall through to memory
  }
  return memoryStore().conversations.find((c) => c.id === id) ?? null
}

/** A user may read a thread if they are a participant, or the operator of its school. */
async function canAccess(conversation: Conversation, userId: string, schoolId: string | null) {
  if (conversation.participant_ids.includes(userId)) return true
  if (schoolId && conversation.school_id && conversation.school_id === schoolId) return true
  return false
}

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in to view messages.' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const conversationId = searchParams.get('conversationId')?.trim() || ''
  if (!conversationId) {
    return NextResponse.json({ error: 'A conversation is required.' }, { status: 400 })
  }

  const conversation = await loadConversation(conversationId)
  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
  }
  const identity = await getMessagingIdentity(user)
  if (!(await canAccess(conversation, user.id, identity.schoolId))) {
    return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 })
  }

  const admin = createAdminClient()
  let messages: Message[] = []
  let fromDb = false
  try {
    const { data, error } = await admin
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
    if (error) throw error
    messages = (data || []) as Message[]
    fromDb = true
  } catch {
    messages = memoryStore().messages.filter((m) => m.conversation_id === conversationId)
  }

  // Mark every message from other people as read by this user.
  const toMark = messages.filter((m) => m.sender_id !== user.id && !m.read_by.includes(user.id))
  if (toMark.length) {
    for (const m of toMark) {
      m.read_by = [...m.read_by, user.id]
    }
    if (fromDb) {
      await Promise.all(
        toMark.map((m) =>
          admin
            .from('messages')
            .update({ read_by: m.read_by })
            .eq('id', m.id)
            .then(() => undefined, () => undefined),
        ),
      )
    }
  }

  return NextResponse.json({ conversationId, messages })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in to send a message.' }, { status: 401 })
  }

  const raw = await req.json().catch(() => null)
  const validation = validateMessagePayload(raw)
  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }
  const { conversationId, body, attachments } = validation.value

  const conversation = await loadConversation(conversationId)
  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
  }
  const identity = await getMessagingIdentity(user)
  if (!(await canAccess(conversation, user.id, identity.schoolId))) {
    return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 })
  }

  const nowIso = new Date().toISOString()
  const message: Message = {
    id: crypto.randomUUID(),
    conversation_id: conversationId,
    sender_id: user.id,
    sender_name: identity.name,
    sender_role: identity.role,
    body,
    attachments,
    read_by: [user.id],
    created_at: nowIso,
  }

  const admin = createAdminClient()
  let persisted = false
  try {
    const { data, error } = await admin
      .from('messages')
      .insert({
        id: message.id,
        conversation_id: message.conversation_id,
        sender_id: message.sender_id,
        sender_name: message.sender_name,
        sender_role: message.sender_role,
        body: message.body,
        attachments: message.attachments,
        read_by: message.read_by,
        created_at: message.created_at,
      })
      .select('*')
      .maybeSingle()
    if (error) throw error
    if (data) {
      Object.assign(message, data)
      persisted = true
    }
    await admin.from('conversations').update({ last_message_at: nowIso }).eq('id', conversationId)
  } catch {
    persisted = false
  }

  if (!persisted) {
    memoryStore().messages.push(message)
    const memConvo = memoryStore().conversations.find((c) => c.id === conversationId)
    if (memConvo) memConvo.last_message_at = nowIso
  }

  return NextResponse.json({ ok: true, message })
}
