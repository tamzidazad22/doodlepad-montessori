import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { type Conversation, type Message } from '@/lib/messaging'
import {
  getMessagingIdentity,
  memoryStore,
  toggleMessageReactionInMemory,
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
    return NextResponse.json({ error: 'Sign in to react to messages.' }, { status: 401 })
  }

  const bodyData = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const messageId =
    typeof bodyData?.messageId === 'string'
      ? bodyData.messageId.trim()
      : typeof bodyData?.message_id === 'string'
        ? (bodyData.message_id as string).trim()
        : ''
  const emoji = typeof bodyData?.emoji === 'string' ? bodyData.emoji.trim() : ''

  if (!messageId || !emoji) {
    return NextResponse.json({ error: 'messageId and emoji are required.' }, { status: 400 })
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

  // Toggle reaction
  const reactions: Record<string, string[]> = { ...(message.reactions ?? {}) }
  const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : []
  const idx = list.indexOf(user.id)
  if (idx >= 0) {
    list.splice(idx, 1)
    if (list.length === 0) {
      delete reactions[emoji]
    } else {
      reactions[emoji] = list
    }
  } else {
    reactions[emoji] = [...list, user.id]
  }

  const admin = createAdminClient()
  try {
    const { error } = await admin.from('messages').update({ reactions }).eq('id', messageId)
    if (error) throw error
  } catch {
    // fallback
  }

  toggleMessageReactionInMemory(messageId, emoji, user.id)
  message.reactions = reactions

  return NextResponse.json({ ok: true, reactions })
}
