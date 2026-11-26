import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type Conversation, type Message } from '@/lib/messaging'
import {
  getUserStatesInMemory,
  getMessagingIdentity,
  memoryStore,
  toggleMessageStarInMemory,
} from '@/lib/messaging-server'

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

/** Loads one message, from the database with an in-memory fallback. */
async function loadMessage(id: string): Promise<Message | null> {
  const admin = createAdminClient()
  try {
    const { data, error } = await admin.from('messages').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    if (data) return data as Message
  } catch {
    // fall through to memory
  }
  return memoryStore().messages.find((m) => m.id === id) ?? null
}

async function canAccess(conversation: Conversation, userId: string, schoolId: string | null) {
  if (conversation.participant_ids.includes(userId)) return true
  if (schoolId && conversation.school_id && conversation.school_id === schoolId) return true
  return false
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in to star messages.' }, { status: 401 })
  }

  const bodyData = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const messageId =
    typeof bodyData?.messageId === 'string'
      ? bodyData.messageId.trim()
      : typeof bodyData?.message_id === 'string'
        ? (bodyData.message_id as string).trim()
        : ''

  if (!messageId) {
    return NextResponse.json({ error: 'messageId is required.' }, { status: 400 })
  }

  const message = await loadMessage(messageId)
  if (!message) {
    return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
  }

  const conversation = await loadConversation(message.conversation_id)
  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
  }

  const identity = await getMessagingIdentity(user)
  if (!(await canAccess(conversation, user.id, identity.schoolId))) {
    return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 })
  }

  const admin = createAdminClient()
  let existing: { is_starred: boolean } | null = null
  try {
    const { data, error } = await admin
      .from('message_user_states')
      .select('is_starred')
      .eq('message_id', messageId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (error) throw error
    existing = data ? { is_starred: Boolean(data.is_starred) } : { is_starred: false }
  } catch {
    existing = getUserStatesInMemory(user.id, [messageId])[messageId] ?? null
  }
  const newStarred = !existing?.is_starred

  try {
    const { error } = await admin.from('message_user_states').upsert(
      {
        message_id: messageId,
        user_id: user.id,
        is_starred: newStarred,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'message_id,user_id' },
    )
    if (error) throw error
  } catch {
    // fallback
  }
  toggleMessageStarInMemory(messageId, user.id)

  return NextResponse.json({ ok: true, is_starred: newStarred })
}
