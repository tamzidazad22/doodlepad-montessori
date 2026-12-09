import { after, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { siteOrigin } from '@/lib/site-origin'
import {
  MESSAGE_BODY_MAX,
  type Conversation,
  type Message,
  validateMessagePayload,
} from '@/lib/messaging'
import {
  editMessageInMemory,
  getMessagingIdentity,
  getUserStatesInMemory,
  memoryStore,
  notifyConversationParticipantsOfMessage,
  setMessageHiddenInMemory,
  softDeleteMessageInMemory,
  toggleMessageReactionInMemory,
} from '@/lib/messaging-server'

type AdminClient = ReturnType<typeof createAdminClient>

async function loadConversation(
  id: string,
  admin = createAdminClient(),
): Promise<Conversation | null> {
  try {
    const { data, error } = await admin.from('conversations').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    if (data) return data as Conversation
  } catch {
    // Fall through to memory.
  }
  return memoryStore().conversations.find((conversation) => conversation.id === id) ?? null
}

async function loadMessage(id: string, admin = createAdminClient()): Promise<Message | null> {
  try {
    const { data, error } = await admin.from('messages').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    if (data) return data as Message
  } catch {
    // Fall through to memory.
  }
  return memoryStore().messages.find((message) => message.id === id) ?? null
}

function canAccess(conversation: Conversation, userId: string, schoolId: string | null): boolean {
  if (conversation.participant_ids.includes(userId)) return true
  return Boolean(schoolId && conversation.school_id && conversation.school_id === schoolId)
}

async function toggleReaction(
  admin: AdminClient,
  message: Message,
  emoji: string,
  userId: string,
): Promise<Record<string, string[]>> {
  const reactions: Record<string, string[]> = { ...(message.reactions || {}) }
  const users = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : []
  if (users.includes(userId)) {
    const remainingUsers = users.filter((id) => id !== userId)
    if (remainingUsers.length === 0) delete reactions[emoji]
    else reactions[emoji] = remainingUsers
  } else {
    users.push(userId)
    reactions[emoji] = users
  }

  try {
    const { error } = await admin.from('messages').update({ reactions }).eq('id', message.id)
    if (error) throw error
  } catch {
    // The in-memory update is the offline/table-missing fallback.
  }
  toggleMessageReactionInMemory(message.id, emoji, userId)
  return reactions
}

export async function GET(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to view messages.' }, { status: 401 })

  const conversationId = req.nextUrl.searchParams.get('conversationId')?.trim() || ''
  if (!conversationId) {
    return NextResponse.json({ error: 'A conversation is required.' }, { status: 400 })
  }

  const admin = createAdminClient()
  const conversation = await loadConversation(conversationId, admin)
  if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })

  const identity = await getMessagingIdentity(user)
  if (!canAccess(conversation, user.id, identity.schoolId)) {
    return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 })
  }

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
    messages = memoryStore().messages.filter((message) => message.conversation_id === conversationId)
  }

  const toMark = messages.filter(
    (message) =>
      message.sender_id !== user.id &&
      !(Array.isArray(message.read_by) ? message.read_by : []).includes(user.id),
  )
  for (const message of toMark) {
    message.read_by = [...(Array.isArray(message.read_by) ? message.read_by : []), user.id]
  }
  if (fromDb && toMark.length > 0) {
    await Promise.all(
      toMark.map((message) =>
        admin
          .from('messages')
          .update({ read_by: message.read_by })
          .eq('id', message.id)
          .then(() => undefined, () => undefined),
      ),
    )
  }

  const messageIds = messages.map((message) => message.id)
  let stateMap: Record<string, { is_starred: boolean; is_hidden: boolean }> = {}
  if (messageIds.length > 0) {
    try {
      const { data: states, error } = await admin
        .from('message_user_states')
        .select('message_id, is_starred, is_hidden')
        .eq('user_id', user.id)
        .in('message_id', messageIds)
      if (error) throw error
      if (states) {
        for (const state of states) {
          stateMap[state.message_id] = {
            is_starred: Boolean(state.is_starred),
            is_hidden: Boolean(state.is_hidden),
          }
        }
      }
    } catch {
      stateMap = getUserStatesInMemory(user.id, messageIds)
    }
  }

  const visibleMessages = messages
    .filter((message) => stateMap[message.id]?.is_hidden !== true)
    .map((message) => ({
      ...message,
      is_starred: Boolean(stateMap[message.id]?.is_starred),
      reactions: message.reactions || {},
    }))
  return NextResponse.json({ conversationId, messages: visibleMessages })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to send a message.' }, { status: 401 })

  const validation = validateMessagePayload(await req.json().catch(() => null))
  if (!validation.valid) {
    return NextResponse.json({ error: validation.errors.join(' ') }, { status: 400 })
  }
  const { conversationId, body, attachments, replyToId, replyPreview } = validation.value

  const admin = createAdminClient()
  const conversation = await loadConversation(conversationId, admin)
  if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })

  const identity = await getMessagingIdentity(user)
  if (!canAccess(conversation, user.id, identity.schoolId)) {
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
    deleted_at: null,
    edited_at: null,
    reply_to_id: replyToId ?? null,
    reply_preview: replyPreview ?? null,
    reactions: {},
  }

  let persisted = false
  try {
    const { data, error } = await admin.from('messages').insert(message).select('*').maybeSingle()
    if (error) throw error
    if (data) Object.assign(message, data)
    persisted = true
    await admin.from('conversations').update({ last_message_at: nowIso }).eq('id', conversationId)
  } catch {
    persisted = false
  }
  if (!persisted) {
    memoryStore().messages.push(message)
    const memoryConversation = memoryStore().conversations.find((item) => item.id === conversationId)
    if (memoryConversation) memoryConversation.last_message_at = nowIso
  }

  after(async () => {
    await notifyConversationParticipantsOfMessage({
      origin: siteOrigin(req.nextUrl.origin),
      conversation,
      message,
      senderUserId: user.id,
    }).catch((err) => console.error('Failed to notify participants of message:', err))
  })

  return NextResponse.json({ ok: true, message })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to update messages.' }, { status: 401 })

  const payload = await req.json().catch(() => null)
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'A valid message update is required.' }, { status: 400 })
  }
  const data = payload as Record<string, unknown>
  const messageId = typeof data.messageId === 'string' ? data.messageId.trim() : ''
  if (!messageId) return NextResponse.json({ error: 'A message is required.' }, { status: 400 })

  const admin = createAdminClient()
  const message = await loadMessage(messageId, admin)
  if (!message) return NextResponse.json({ error: 'Message not found.' }, { status: 404 })

  if (Object.prototype.hasOwnProperty.call(data, 'body')) {
    const body = typeof data.body === 'string' ? data.body.trim() : ''
    if (!body) return NextResponse.json({ error: 'Message body cannot be empty.' }, { status: 400 })
    if (body.length > MESSAGE_BODY_MAX) {
      return NextResponse.json(
        { error: `A message cannot be longer than ${MESSAGE_BODY_MAX} characters.` },
        { status: 400 },
      )
    }

    const identity = await getMessagingIdentity(user)
    if (message.sender_id !== user.id && identity.role !== 'operator') {
      return NextResponse.json({ error: 'You cannot edit this message.' }, { status: 403 })
    }

    const editedAt = new Date().toISOString()
    try {
      const { error } = await admin
        .from('messages')
        .update({ body, edited_at: editedAt })
        .eq('id', messageId)
      if (error) throw error
    } catch {
      // The in-memory update is the offline/table-missing fallback.
    }
    message.body = body
    message.edited_at = editedAt
    const memoryMessage = editMessageInMemory(messageId, body)
    return NextResponse.json({ ok: true, message: memoryMessage ?? message })
  }

  if (Object.prototype.hasOwnProperty.call(data, 'emoji')) {
    const emoji = typeof data.emoji === 'string' ? data.emoji.trim() : ''
    if (!emoji) return NextResponse.json({ error: 'An emoji reaction is required.' }, { status: 400 })

    const conversation = await loadConversation(message.conversation_id, admin)
    if (!conversation) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    const identity = await getMessagingIdentity(user)
    if (!canAccess(conversation, user.id, identity.schoolId)) {
      return NextResponse.json({ error: 'You do not have access to this conversation.' }, { status: 403 })
    }

    const reactions = await toggleReaction(admin, message, emoji, user.id)
    return NextResponse.json({ ok: true, reactions })
  }

  return NextResponse.json({ error: 'No supported message update was provided.' }, { status: 400 })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to delete messages.' }, { status: 401 })

  const id = req.nextUrl.searchParams.get('id')?.trim() || ''
  const scope = req.nextUrl.searchParams.get('scope')?.trim() || 'all'
  if (!id) return NextResponse.json({ error: 'A message is required.' }, { status: 400 })
  if (scope !== 'all' && scope !== 'me') {
    return NextResponse.json({ error: 'Delete scope must be "all" or "me".' }, { status: 400 })
  }

  const admin = createAdminClient()
  if (scope === 'me') {
    try {
      const { error } = await admin.from('message_user_states').upsert(
        {
          message_id: id,
          user_id: user.id,
          is_hidden: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'message_id,user_id' },
      )
      if (error) throw error
    } catch {
      // The in-memory update is the offline/table-missing fallback.
    }
    setMessageHiddenInMemory(id, user.id, true)
    return NextResponse.json({ ok: true, scope: 'me' })
  }

  const message = await loadMessage(id, admin)
  if (!message) return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
  const identity = await getMessagingIdentity(user)
  if (message.sender_id !== user.id && identity.role !== 'operator') {
    return NextResponse.json({ error: 'You cannot delete this message.' }, { status: 403 })
  }

  const deletedAt = new Date().toISOString()
  const body = 'This message was deleted'
  const attachments: Message['attachments'] = []
  try {
    const { error } = await admin
      .from('messages')
      .update({ deleted_at: deletedAt, body, attachments })
      .eq('id', id)
    if (error) throw error
  } catch {
    // The in-memory update is the offline/table-missing fallback.
  }
  softDeleteMessageInMemory(id)
  return NextResponse.json({ ok: true, scope: 'all' })
}
