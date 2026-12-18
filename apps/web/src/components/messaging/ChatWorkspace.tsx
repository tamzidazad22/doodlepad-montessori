'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  MessageSquare,
  Plus,
  Send,
  ArrowLeft,
  Megaphone,
  Paperclip,
  Smile,
  Bold,
  Italic,
  List,
  Link as LinkIcon,
  X,
  Loader2,
  Star,
  CornerUpLeft,
} from 'lucide-react'
import type {
  ConversationWithMeta,
  Message,
  MessageAttachment,
  ParticipantRole,
  ParticipantSummary,
} from '@/lib/messaging'
import {
  formatMessageTimestamp,
  EMPTY_INBOX_HINTS,
  getEmptyInboxCopy,
  getNewConversationButtonTitle,
} from '@/lib/messaging'
import { firstNameOf, fillPlaceholders } from '@/lib/message-templates'
import TemplateTools from './TemplateTools'
import EmojiPickerPopover from './EmojiPickerPopover'
import MessageAttachmentBubble from './MessageAttachmentBubble'
import MessageBubbleToolbar from './MessageBubbleToolbar'
import MessageReactions from './MessageReactions'
import StarredMessagesDrawer from './StarredMessagesDrawer'
import DeleteConfirmModal from './DeleteConfirmModal'

export { EMPTY_INBOX_HINTS, getEmptyInboxCopy, getNewConversationButtonTitle }

interface Me {
  id: string
  name: string
  role: ParticipantRole
}

interface Props {
  /** The signed-in user's role, used for copy and the new-conversation prompt. */
  role: ParticipantRole
  /** The existing school announcements experience, shown under the second tab. */
  announcementsSlot: React.ReactNode
  /** Heading shown above the whole workspace. */
  title?: string
  subtitle?: string
  /**
   * When set, the page is driven by the URL (sidebar links open Messages or Announcements directly):
   * the in-page tab bar is hidden and the Post School Announcement button navigates instead.
   */
  view?: 'messages' | 'announcements'
  /** Where the announcements view lives; used with `view`. */
  announcementsHref?: string
  /** Optional top navigation tabs slot rendered beneath the header. */
  topNavSlot?: React.ReactNode
}

const ROLE_META: Record<ParticipantRole, { label: string; dot: string; badge: string }> = {
  operator: {
    label: 'Office',
    dot: 'var(--role-operator)',
    badge: 'bg-blue-50 text-blue-700',
  },
  teacher_guide: {
    label: 'Guide',
    dot: 'var(--role-teacher)',
    badge: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
  },
  parent: {
    label: 'Parent',
    dot: 'var(--role-parent)',
    badge: 'bg-amber-50 text-amber-700',
  },
  student: {
    label: 'Student',
    dot: 'var(--role-student)',
    badge: 'bg-violet-50 text-[var(--role-student-text)]',
  },
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

const RECIPIENT_PROMPT: Record<ParticipantRole, string> = {
  parent: 'Message your child’s guide',
  teacher_guide: 'Message a parent or student',
  student: 'Message your guide',
  operator: 'Message a family or staff guide',
}

function renderInline(text: string, outgoing: boolean): React.ReactNode[] {
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g
  const parts = text.split(regex)
  return parts.map((part, index) => {
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={index} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={index} className="italic">
          {part.slice(1, -1)}
        </em>
      )
    }
    if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
      const closingBracket = part.indexOf('](')
      const label = part.slice(1, closingBracket)
      const rawUrl = part.slice(closingBracket + 2, -1).trim()
      const isSafe = /^(https?:|\/|mailto:)/i.test(rawUrl)
      if (isSafe) {
        return (
          <a
            key={index}
            href={rawUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline underline-offset-2 hover:opacity-80 ${
              outgoing ? 'text-emerald-700 font-medium underline' : 'text-blue-600 font-medium'
            }`}
          >
            {label}
          </a>
        )
      }
      return label
    }
    return <span key={index}>{part}</span>
  })
}

function FormattedMessageBody({ text, outgoing }: { text: string; outgoing: boolean }) {
  if (!text) return null
  const lines = text.split('\n')
  return (
    <div className="space-y-1 text-sm leading-6">
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim()
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 pl-1">
              <span className={`shrink-0 ${outgoing ? 'text-emerald-700' : 'text-[var(--slate)]'}`}>
                •
              </span>
              <span>{renderInline(line.replace(/^[-*]\s+/, ''), outgoing)}</span>
            </div>
          )
        }
        return (
          <p key={lineIdx} className="min-h-[1.25rem]">
            {renderInline(line, outgoing)}
          </p>
        )
      })}
    </div>
  )
}

export default function ChatWorkspace({
  role,
  announcementsSlot,
  title,
  subtitle,
  view,
  announcementsHref,
  topNavSlot,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [localTab, setTab] = useState<'messages' | 'announcements'>('messages')
  const tab = view ?? localTab
  const openAnnouncements = () =>
    view && announcementsHref ? router.push(announcementsHref) : setTab('announcements')

  const [conversations, setConversations] = useState<ConversationWithMeta[]>([])
  const [recipients, setRecipients] = useState<ParticipantSummary[]>([])
  const [me, setMe] = useState<Me | null>(null)
  const [loadingList, setLoadingList] = useState(true)

  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingThread, setLoadingThread] = useState(false)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  // Interactive messaging state
  const [replyingTo, setReplyingTo] = useState<{
    id: string
    sender_name: string
    body: string
    attachments?: MessageAttachment[]
  } | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean
    messageId: string | null
    canDeleteForEveryone: boolean
  }>({ isOpen: false, messageId: null, canDeleteForEveryone: false })
  const [showStarredDrawer, setShowStarredDrawer] = useState(false)
  const [activeReactionPickerMessageId, setActiveReactionPickerMessageId] = useState<string | null>(
    null,
  )
  const [activeMobileToolbarMessageId, setActiveMobileToolbarMessageId] = useState<string | null>(
    null,
  )
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null)

  // Attachments and Formatting states
  const [pendingAttachments, setPendingAttachments] = useState<MessageAttachment[]>([])
  const [uploadingFiles, setUploadingFiles] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showLinkModal, setShowLinkModal] = useState(false)
  const [linkText, setLinkText] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [isDragging, setIsDragging] = useState(false)

  const [showNew, setShowNew] = useState(false)
  const [newRecipient, setNewRecipient] = useState('')
  const [newBody, setNewBody] = useState('')
  const [starting, setStarting] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/conversations')
      const data = await res.json()
      if (res.ok) {
        setConversations(data.conversations || [])
        setRecipients(data.recipients || [])
        setMe(data.me || null)

        const toParam = searchParams?.get('to')
        if (toParam && (data.recipients || []).length > 0) {
          const match = (data.recipients as ParticipantSummary[]).find(
            (r) =>
              r.id === toParam ||
              r.id.toLowerCase() === toParam.toLowerCase() ||
              (r.subtitle && r.subtitle.toLowerCase().includes(toParam.toLowerCase())),
          )
          if (match) {
            setShowNew(true)
            setNewRecipient(match.id)
          }
        }
      }
    } catch {
      // keep whatever is shown
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 88), 384)}px`
  }, [draft])

  const openConversation = useCallback(async (id: string) => {
    setActiveId(id)
    setError('')
    setLoadingThread(true)
    setPendingAttachments([])
    setReplyingTo(null)
    setEditingMessageId(null)
    setActiveReactionPickerMessageId(null)
    setActiveMobileToolbarMessageId(null)

    // Optimistically clear the unread badge for this thread.
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
    )
    try {
      const res = await fetch(`/api/messages?conversationId=${encodeURIComponent(id)}`)
      const data = await res.json()
      if (res.ok) setMessages(data.messages || [])
      else setError(data.error || 'This conversation could not be opened.')
    } catch {
      setError('This conversation could not be opened. Check your connection.')
    } finally {
      setLoadingThread(false)
    }
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loadingThread])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  )

  const userNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    if (me) {
      map[me.id] = me.name
    }
    if (activeConversation?.otherParticipants) {
      for (const p of activeConversation.otherParticipants) {
        map[p.id] = p.name
      }
    }
    for (const r of recipients) {
      map[r.id] = r.name
    }
    for (const m of messages) {
      if (m.sender_id && m.sender_name) {
        map[m.sender_id] = m.sender_name
      }
    }
    return map
  }, [me, activeConversation, recipients, messages])

  const availableRecipients = useMemo(() => {
    const map = new Map<string, ParticipantSummary>()
    for (const r of recipients) {
      if (r.id) map.set(r.id, r)
    }
    for (const c of conversations) {
      for (const p of c.otherParticipants || []) {
        if (p.id && p.id !== me?.id && !map.has(p.id)) {
          map.set(p.id, p)
        }
      }
    }
    return Array.from(map.values())
  }, [recipients, conversations, me?.id])

  const starredMessages = useMemo(() => {
    return messages.filter((m) => Boolean(m.is_starred && !m.deleted_at))
  }, [messages])

  const handleFileUpload = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files)
    if (fileArray.length === 0) return

    setUploadingFiles(true)
    setError('')

    try {
      for (const file of fileArray) {
        if (file.size > 25 * 1024 * 1024) {
          setError(`File "${file.name}" exceeds the 25 MB limit.`)
          continue
        }

        const formData = new FormData()
        formData.append('file', file)

        const res = await fetch('/api/messages/attachments', {
          method: 'POST',
          body: formData,
        })

        const data = await res.json()
        if (!res.ok || !data.ok) {
          setError(data.error || `Failed to upload "${file.name}".`)
          continue
        }

        if (data.attachment) {
          setPendingAttachments((prev) => [...prev, data.attachment])
        }
      }
    } catch {
      setError('Failed to upload file. Check your connection.')
    } finally {
      setUploadingFiles(false)
    }
  }, [])

  const insertFormat = useCallback((before: string, after: string, defaultText: string = '') => {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const text = textarea.value
    const selected = text.substring(start, end)
    const content = selected || defaultText
    const replacement = `${before}${content}${after}`
    const nextValue = text.substring(0, start) + replacement + text.substring(end)
    setDraft(nextValue)
    setTimeout(() => {
      textarea.focus()
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + content.length,
      )
    }, 0)
  }, [])

  const insertList = useCallback(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const text = textarea.value
    const selected = text.substring(start, end)
    if (selected) {
      const lines = selected.split('\n')
      const replacement = lines.map((l) => (l.startsWith('- ') ? l : `- ${l}`)).join('\n')
      const nextValue = text.substring(0, start) + replacement + text.substring(end)
      setDraft(nextValue)
    } else {
      const beforeCursor = text.substring(0, start)
      const needsNewline = beforeCursor.length > 0 && !beforeCursor.endsWith('\n')
      const prefix = needsNewline ? '\n- ' : '- '
      const nextValue = text.substring(0, start) + prefix + text.substring(end)
      setDraft(nextValue)
      setTimeout(() => {
        textarea.focus()
        textarea.setSelectionRange(start + prefix.length, start + prefix.length)
      }, 0)
    }
  }, [])

  const insertEmoji = useCallback((emoji: string) => {
    const textarea = textareaRef.current
    if (!textarea) {
      setDraft((prev) => prev + emoji)
      setShowEmojiPicker(false)
      return
    }
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const text = textarea.value
    const nextValue = text.substring(0, start) + emoji + text.substring(end)
    setDraft(nextValue)
    setShowEmojiPicker(false)
    setTimeout(() => {
      textarea.focus()
      textarea.setSelectionRange(start + emoji.length, start + emoji.length)
    }, 0)
  }, [])

  const sendMessage = useCallback(async () => {
    let body = draft.trim()
    if ((!body && pendingAttachments.length === 0) || !activeId || !me) return
    const activeConv = conversations.find((c) => c.id === activeId)
    const activeRecipient = activeConv?.otherParticipants?.[0]
    if (activeRecipient && body) {
      body = fillPlaceholders(body, {
        first_name: firstNameOf(activeRecipient.name),
        sender_name: me?.name,
      }).trim()
    }
    setSending(true)
    setError('')

    const currentReply = replyingTo

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeId,
          body,
          attachments: pendingAttachments,
          replyToId: currentReply?.id || undefined,
          replyPreview: currentReply
            ? {
                id: currentReply.id,
                sender_name: currentReply.sender_name,
                body: currentReply.body.slice(0, 150),
              }
            : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'That message did not send. Try again.')
        return
      }
      setMessages((prev) => [...prev, data.message as Message])
      setDraft('')
      setPendingAttachments([])
      setReplyingTo(null)
      const preview =
        body.slice(0, 120) ||
        (pendingAttachments.length === 1 ? 'Sent an attachment' : 'Sent attachments')
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === activeId
              ? {
                  ...c,
                  lastMessagePreview: preview,
                  last_message_at: data.message.created_at,
                }
              : c,
          )
          .sort(
            (a, b) =>
              new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime(),
          ),
      )
    } catch {
      setError('That message did not send. Check your connection.')
    } finally {
      setSending(false)
    }
  }, [draft, pendingAttachments, activeId, me, conversations, replyingTo])

  // Reaction toggle handler
  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!me) return

      // Optimistic update
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m
          const reactions = { ...(m.reactions || {}) }
          const currentList = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : []
          const existingIdx = currentList.indexOf(me.id)

          if (existingIdx >= 0) {
            currentList.splice(existingIdx, 1)
            if (currentList.length === 0) {
              delete reactions[emoji]
            } else {
              reactions[emoji] = currentList
            }
          } else {
            reactions[emoji] = [...currentList, me.id]
          }

          return { ...m, reactions }
        }),
      )

      try {
        const res = await fetch('/api/messages/reactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageId, emoji }),
        })
        const data = await res.json()
        if (res.ok && data.reactions) {
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, reactions: data.reactions } : m)),
          )
        }
      } catch {
        // Optimistic state remains smooth
      }
    },
    [me],
  )

  // Star toggle handler
  const handleToggleStar = useCallback(async (messageId: string) => {
    // Optimistic toggle
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m
        return { ...m, is_starred: !m.is_starred }
      }),
    )

    try {
      const res = await fetch('/api/messages/star', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId }),
      })
      const data = await res.json()
      if (res.ok && typeof data.is_starred === 'boolean') {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, is_starred: data.is_starred } : m)),
        )
      }
    } catch {
      // Optimistic state remains
    }
  }, [])

  // Start inline edit
  const handleStartEdit = useCallback((message: Message) => {
    setEditingMessageId(message.id)
    setEditDraft(message.body)
  }, [])

  // Save inline edit
  const handleSaveEdit = useCallback(
    async (messageId: string) => {
      const newBody = editDraft.trim()
      if (!newBody) return

      setSavingEdit(true)
      const nowIso = new Date().toISOString()

      // Optimistic update
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, body: newBody, edited_at: nowIso } : m,
        ),
      )
      setEditingMessageId(null)

      try {
        const res = await fetch('/api/messages', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageId, body: newBody }),
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || 'Failed to edit message.')
        } else if (data.message) {
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, ...data.message } : m)),
          )
        }
      } catch {
        setError('Failed to edit message. Check your connection.')
      } finally {
        setSavingEdit(false)
      }
    },
    [editDraft],
  )

  // Open delete dialog
  const handleOpenDeleteModal = useCallback(
    (message: Message) => {
      const canDeleteForEveryone = Boolean((me && message.sender_id === me.id) || role === 'operator')
      setDeleteModal({ isOpen: true, messageId: message.id, canDeleteForEveryone })
    },
    [me, role],
  )

  // Confirm delete message
  const handleConfirmDelete = useCallback(
    async (scope: 'all' | 'me') => {
      const messageId = deleteModal.messageId
      if (!messageId) return

      setDeleteModal({ isOpen: false, messageId: null, canDeleteForEveryone: false })

      // Optimistic update
      if (scope === 'all') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  deleted_at: new Date().toISOString(),
                  body: '',
                  attachments: [],
                  reactions: {},
                }
              : m,
          ),
        )
      } else {
        // Delete for me removes it from current viewer's view
        setMessages((prev) => prev.filter((m) => m.id !== messageId))
      }

      try {
        const res = await fetch(
          `/api/messages?id=${encodeURIComponent(messageId)}&scope=${scope}`,
          { method: 'DELETE' },
        )
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || 'Failed to delete message.')
        }
      } catch {
        setError('Failed to delete message. Check your connection.')
      }
    },
    [deleteModal.messageId],
  )

  // Reply trigger
  const handleReply = useCallback((message: Message) => {
    setReplyingTo({
      id: message.id,
      sender_name: message.sender_name,
      body: message.body,
      attachments: message.attachments,
    })
    textareaRef.current?.focus()
  }, [])

  // Scroll to quoted or starred message
  const handleScrollToMessage = useCallback((targetMessageId: string) => {
    setShowStarredDrawer(false)
    const el = document.getElementById(`message-${targetMessageId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlightedMessageId(targetMessageId)
      setTimeout(() => setHighlightedMessageId(null), 2000)
    }
  }, [])

  const startConversation = useCallback(async () => {
    if (!newRecipient) return
    const recipient = availableRecipients.find((r) => r.id === newRecipient)
    const bodyToSend = recipient
      ? fillPlaceholders(newBody, {
          first_name: firstNameOf(recipient.name),
          sender_name: me?.name,
        }).trim()
      : newBody.trim()
    setStarting(true)
    setError('')
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientId: newRecipient, body: bodyToSend || undefined }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'This conversation could not be started.')
        return
      }
      setShowNew(false)
      setNewRecipient('')
      setNewBody('')
      await loadConversations()
      const id = data.conversation?.id
      if (id) await openConversation(id)
    } catch {
      setError('This conversation could not be started. Check your connection.')
    } finally {
      setStarting(false)
    }
  }, [newRecipient, newBody, availableRecipients, me, loadConversations, openConversation])

  const totalUnread = conversations.reduce((n, c) => n + c.unreadCount, 0)

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)]">
          {title ?? 'Messages'}
        </h1>
        {subtitle && <p className="mt-0.5 text-sm text-[var(--slate)]">{subtitle}</p>}
      </div>

      {topNavSlot}

      {/* Tabs: real conversations and the school broadcast announcements. */}
      {!view && (
        <div
          role="tablist"
          aria-label="Messages and announcements"
          className="mb-6 flex w-full rounded-[11px] md:inline-flex md:w-auto border border-[var(--line)] bg-[var(--bg-soft)] p-1"
        >
          <button
            role="tab"
            aria-selected={tab === 'messages'}
            onClick={() => setTab('messages')}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-sm font-semibold transition-colors md:flex-none md:px-4 ${
              tab === 'messages'
                ? 'bg-white text-[var(--navy)] shadow-sm'
                : 'text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Messages
            {totalUnread > 0 && (
              <span className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--emerald)] px-1.5 text-xs font-bold text-white">
                {totalUnread}
              </span>
            )}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'announcements'}
            onClick={() => setTab('announcements')}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[8px] px-3 py-2 text-sm font-semibold transition-colors md:flex-none md:px-4 ${
              tab === 'announcements'
                ? 'bg-white text-[var(--navy)] shadow-sm'
                : 'text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <Megaphone className="h-4 w-4" />
            School announcements
          </button>
        </div>
      )}

      {tab === 'announcements' ? (
        <div>{announcementsSlot}</div>
      ) : (
        <div
          className={`grid grid-cols-1 overflow-hidden rounded-[13px] border border-[var(--line)] bg-white md:h-auto md:min-h-[32rem] md:grid-cols-[20rem_1fr] ${
            activeId ? 'h-[calc(100dvh-8.5rem)] grid-rows-[minmax(0,1fr)]' : 'min-h-[32rem]'
          }`}
        >
          {/* Conversation list */}
          <aside
            className={`flex flex-col border-[var(--line)] md:border-r ${
              activeId ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <p className="text-sm font-bold text-[var(--navy)]">Inbox</p>
              <button
                onClick={() => setShowNew(true)}
                className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {loadingList ? (
                <p className="px-4 py-6 text-sm text-[var(--slate)]">Loading messages…</p>
              ) : conversations.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <MessageSquare className="mx-auto mb-2 h-8 w-8 text-[var(--slate-light)]" />
                  <p className="text-sm font-semibold text-[var(--navy)]">No messages yet</p>
                  <p className="mt-1 text-xs text-[var(--slate)]">
                    {getEmptyInboxCopy(role, recipients.length)}
                  </p>
                </div>
              ) : (
                <ul>
                  {conversations.map((c) => {
                    const other = c.otherParticipants[0]
                    const meta =
                      other && ROLE_META[other.role] ? ROLE_META[other.role] : ROLE_META.operator
                    const isActive = c.id === activeId
                    return (
                      <li key={c.id}>
                        <button
                          onClick={() => openConversation(c.id)}
                          className={`flex w-full items-start gap-3 border-b border-[var(--line)] px-4 py-3 text-left transition-colors hover:bg-[var(--bg-soft)] ${
                            isActive ? 'bg-[var(--bg-soft)]' : ''
                          }`}
                        >
                          <span
                            className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: meta.dot }}
                            aria-hidden
                          >
                            {initials(c.displayTitle)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-bold text-[var(--navy)]">
                                {c.displayTitle}
                              </span>
                              <span className="flex-shrink-0 text-[11px] text-[var(--slate-light)]">
                                {formatMessageTimestamp(c.last_message_at)}
                              </span>
                            </span>
                            <span className="mt-0.5 flex items-center justify-between gap-2">
                              <span className="truncate text-xs text-[var(--slate)]">
                                {c.lastMessagePreview}
                              </span>
                              {c.unreadCount > 0 && (
                                <span className="inline-flex min-w-[18px] flex-shrink-0 items-center justify-center rounded-full bg-[var(--emerald)] px-1.5 text-[11px] font-bold text-white">
                                  {c.unreadCount}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* Active thread */}
          <section className={`min-h-0 flex-col ${activeId ? 'flex' : 'hidden md:flex'}`}>
            {!activeConversation ? (
              conversations.length === 0 && recipients.length === 0 && role === 'operator' ? (
                <div className="flex flex-1 items-center justify-center p-8 text-center">
                  <div className="max-w-md">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)]">
                      <MessageSquare className="h-6 w-6 text-[var(--navy)]" />
                    </div>
                    <h2 className="text-base font-bold text-[var(--navy)]">
                      Direct messaging is ready
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--slate)]">
                      Once staff guides or families are added to your school, you can send 1:1 direct messages here as the School Office.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <Link
                        href="/staff"
                        className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
                      >
                        Manage Staff Guides
                      </Link>
                      <Link
                        href="/families"
                        className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
                      >
                        View Families
                      </Link>
                      <button
                        type="button"
                        onClick={openAnnouncements}
                        className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--navy)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-hover)]"
                      >
                        <Megaphone className="h-3.5 w-3.5" />
                        Post School Announcement
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center p-10 text-center">
                  <div>
                    <MessageSquare className="mx-auto mb-3 h-10 w-10 text-[var(--slate-light)]" />
                    <p className="text-sm font-semibold text-[var(--navy)]">
                      Select a conversation
                    </p>
                    <p className="mt-1 text-xs text-[var(--slate)]">
                      Choose a thread on the left, or start a new one.
                    </p>
                  </div>
                </div>
              )
            ) : (
              <>
                <header className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => setActiveId(null)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--slate)] hover:bg-[var(--bg-soft)] md:hidden"
                      aria-label="Back to inbox"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--navy)]">
                        {activeConversation.displayTitle}
                      </p>
                      {activeConversation.otherParticipants[0] && (
                        <span
                          className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            (ROLE_META[activeConversation.otherParticipants[0].role] ?? ROLE_META.operator).badge
                          }`}
                        >
                          {(ROLE_META[activeConversation.otherParticipants[0].role] ?? ROLE_META.operator).label}
                          {activeConversation.otherParticipants[0].subtitle
                            ? ` · ${activeConversation.otherParticipants[0].subtitle}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Header Actions: Starred messages button */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowStarredDrawer(true)}
                      className="relative flex h-11 w-11 items-center justify-center rounded-lg text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] md:h-auto md:w-auto md:p-2"
                      title="Starred messages"
                      aria-label="View starred messages"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          starredMessages.length > 0 ? 'fill-amber-400 text-amber-500' : ''
                        }`}
                      />
                      {starredMessages.length > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-white">
                          {starredMessages.length}
                        </span>
                      )}
                    </button>
                  </div>
                </header>

                <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[var(--bg)] px-4 py-5">
                  {loadingThread ? (
                    <p className="text-center text-sm text-[var(--slate)]">Loading messages…</p>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-sm text-[var(--slate)]">
                      No messages yet. Say hello to start the conversation.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const outgoing = me ? m.sender_id === me.id : false
                      const isDeleted = Boolean(m.deleted_at)
                      const isEditing = editingMessageId === m.id
                      const isHighlighted = highlightedMessageId === m.id
                      const meta =
                        ROLE_META[(m.sender_role as ParticipantRole) ?? 'operator'] ??
                        ROLE_META.operator

                      return (
                        <div
                          key={m.id}
                          id={`message-${m.id}`}
                          className={`group relative flex transition-all duration-300 ${
                            outgoing ? 'justify-end' : 'justify-start'
                          } ${
                            isHighlighted
                              ? 'rounded-[14px] ring-2 ring-[var(--emerald)] ring-offset-2'
                              : ''
                          }`}
                        >
                          <div
                            className={`relative max-w-[78%] ${
                              outgoing ? 'items-end' : 'items-start'
                            }`}
                            onClick={() => {
                              // On touch screens, tap toggles toolbar visibility
                              setActiveMobileToolbarMessageId((prev) =>
                                prev === m.id ? null : m.id,
                              )
                            }}
                          >
                            {!outgoing && !isDeleted && (
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--navy)]">
                                {m.sender_name}
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                              </p>
                            )}

                            {/* Floating Action Toolbar on hover / tap */}
                            {!isDeleted && (
                              <div
                                className={`transition-opacity duration-150 ${
                                  activeMobileToolbarMessageId === m.id
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                                }`}
                              >
                                <MessageBubbleToolbar
                                  message={m}
                                  outgoing={outgoing}
                                  isMe={Boolean(me && m.sender_id === me.id)}
                                  isStarred={Boolean(m.is_starred)}
                                  onQuickReaction={(emoji) => handleToggleReaction(m.id, emoji)}
                                  onOpenEmojiPicker={() =>
                                    setActiveReactionPickerMessageId((prev) =>
                                      prev === m.id ? null : m.id,
                                    )
                                  }
                                  onReply={() => handleReply(m)}
                                  onToggleStar={() => handleToggleStar(m.id)}
                                  onCopy={() => {
                                    if (m.body) {
                                      navigator.clipboard?.writeText(m.body)
                                    }
                                  }}
                                  onEdit={() => handleStartEdit(m)}
                                  onDelete={() => handleOpenDeleteModal(m)}
                                />
                              </div>
                            )}

                            {/* Full Emoji Picker Popover for Reactions */}
                            {activeReactionPickerMessageId === m.id && (
                              <div
                                className={`absolute z-30 ${
                                  outgoing ? 'right-0' : 'left-0'
                                } top-full mt-1`}
                              >
                                <EmojiPickerPopover
                                  onSelect={(emoji) => {
                                    handleToggleReaction(m.id, emoji)
                                    setActiveReactionPickerMessageId(null)
                                  }}
                                  onClose={() => setActiveReactionPickerMessageId(null)}
                                />
                              </div>
                            )}

                            {/* Message Bubble Body */}
                            <div
                              className={`rounded-[13px] px-3.5 py-2.5 text-sm leading-6 shadow-xs ${
                                isDeleted
                                  ? 'border border-dashed border-[var(--line)] bg-[var(--bg-soft)]/60 text-[var(--slate)]'
                                  : outgoing
                                    ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[var(--navy)]'
                                    : 'border border-[var(--line)] bg-white text-[var(--navy)]'
                              }`}
                            >
                              {/* Tombstone for deleted messages */}
                              {isDeleted ? (
                                <p className="flex items-center gap-1.5 text-xs italic text-[var(--slate)]">
                                  <span className="font-mono text-sm not-italic opacity-70">⊘</span>
                                  <span>This message was deleted</span>
                                </p>
                              ) : (
                                <>
                                  {/* Quoted / Replied reference */}
                                  {(m.reply_preview || m.reply_to_id) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        m.reply_to_id && handleScrollToMessage(m.reply_to_id)
                                      }
                                      className={`mb-2 flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-opacity hover:opacity-85 ${
                                        outgoing
                                          ? 'border-l-2 border-emerald-500 bg-emerald-100/70 text-[var(--navy)]'
                                          : 'border-l-2 border-[var(--navy)] bg-[var(--bg-soft)] text-[var(--navy)]'
                                      }`}
                                    >
                                      <CornerUpLeft className="mt-0.5 h-3 w-3 shrink-0 opacity-80" />
                                      <div className="min-w-0 flex-1">
                                        <p className="font-semibold truncate">
                                          {m.reply_preview?.sender_name || 'Replied message'}
                                        </p>
                                        <p
                                          className={`truncate text-[11px] ${
                                            outgoing ? 'text-emerald-900/80' : 'text-[var(--slate)]'
                                          }`}
                                        >
                                          {m.reply_preview?.body || 'Click to view original message'}
                                        </p>
                                      </div>
                                    </button>
                                  )}

                                  {/* Inline Edit Form */}
                                  {isEditing ? (
                                    <div className="space-y-2 py-0.5">
                                      <textarea
                                        value={editDraft}
                                        onChange={(e) => setEditDraft(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault()
                                            handleSaveEdit(m.id)
                                          } else if (e.key === 'Escape') {
                                            setEditingMessageId(null)
                                          }
                                        }}
                                        rows={3}
                                        className="w-full rounded-lg border border-[var(--line)] bg-white p-2 text-xs text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                                        autoFocus
                                      />
                                      <div className="flex justify-end gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setEditingMessageId(null)}
                                          className={`rounded px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-soft)] ${
                                            outgoing ? 'text-[var(--slate)] hover:text-[var(--navy)]' : 'text-[var(--slate)]'
                                          }`}
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingEdit || !editDraft.trim()}
                                          onClick={() => handleSaveEdit(m.id)}
                                          className="rounded bg-[var(--emerald)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--emerald-dark)] disabled:opacity-50"
                                        >
                                          {savingEdit ? 'Saving…' : 'Save'}
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      {m.body && (
                                        <FormattedMessageBody text={m.body} outgoing={outgoing} />
                                      )}
                                      {m.attachments && m.attachments.length > 0 && (
                                        <div className={m.body ? 'mt-2 space-y-1.5' : 'space-y-1.5'}>
                                          {m.attachments.map((att, idx) => (
                                            <MessageAttachmentBubble
                                              key={idx}
                                              attachment={att}
                                              outgoing={outgoing}
                                            />
                                          ))}
                                        </div>
                                      )}
                                    </>
                                  )}
                                </>
                              )}
                            </div>

                            {/* Timestamp & (edited) indicator */}
                            {!isDeleted && (
                              <p
                                className={`mt-1 text-[11px] text-[var(--slate-light)] ${
                                  outgoing ? 'text-right' : 'text-left'
                                }`}
                              >
                                {formatMessageTimestamp(m.created_at)}
                                {m.edited_at && (
                                  <span className="ml-1 italic text-[var(--slate-light)]">
                                    (edited)
                                  </span>
                                )}
                              </p>
                            )}

                            {/* Reaction Summary Pills */}
                            {!isDeleted && (
                              <MessageReactions
                                reactions={m.reactions}
                                currentUserId={me?.id}
                                userNameMap={userNameMap}
                                onToggleReaction={(emoji) => handleToggleReaction(m.id, emoji)}
                                onOpenPicker={() =>
                                  setActiveReactionPickerMessageId((prev) =>
                                    prev === m.id ? null : m.id,
                                  )
                                }
                                outgoing={outgoing}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <div
                  className={`relative border-t border-[var(--line)] transition-colors ${
                    isDragging ? 'bg-blue-50/60 ring-2 ring-inset ring-blue-400' : ''
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setIsDragging(true)
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setIsDragging(false)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setIsDragging(false)
                    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
                      handleFileUpload(e.dataTransfer.files)
                    }
                  }}
                >
                  {role === 'operator' && (
                    <div className="px-3 pt-2.5">
                      <TemplateTools
                        kind="message"
                        current={{ body: draft }}
                        values={{
                          first_name: firstNameOf(activeConversation.otherParticipants[0]?.name),
                          sender_name: me?.name,
                        }}
                        onApply={(t) => setDraft(t.body)}
                      />
                    </div>
                  )}

                  {/* Active Quote/Reply Banner above composer */}
                  {replyingTo && (
                    <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg-soft)] px-3.5 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-6 w-1 rounded-full bg-[var(--navy)] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--navy)] truncate">
                            Replying to {replyingTo.sender_name}
                          </p>
                          <p className="text-[var(--slate)] truncate text-[11px]">
                            {replyingTo.body ||
                              (replyingTo.attachments?.length ? 'Attachment' : '')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        className="rounded p-1 text-[var(--slate)] hover:bg-gray-200 hover:text-[var(--navy)] transition-colors"
                        title="Cancel reply"
                        aria-label="Cancel reply"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Active Attachments Tray */}
                  {(pendingAttachments.length > 0 || uploadingFiles) && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2">
                      {pendingAttachments.map((att, idx) => (
                        <div
                          key={`${att.name}-${idx}`}
                          className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-xs text-[var(--navy)] shadow-sm"
                        >
                          <Paperclip className="h-3.5 w-3.5 text-[var(--slate)]" />
                          <span className="max-w-[150px] truncate font-medium">{att.name}</span>
                          {att.formattedSize && (
                            <span className="text-[10px] text-[var(--slate)]">({att.formattedSize})</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="ml-1 rounded p-0.5 text-[var(--slate)] hover:bg-gray-100 hover:text-red-600"
                            title="Remove attachment"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      {uploadingFiles && (
                        <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] px-2.5 py-1 text-xs text-[var(--slate)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--navy)]" />
                          <span>Uploading...</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hidden file input */}
                  <input
                    type="file"
                    multiple
                    ref={fileInputRef}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileUpload(e.target.files)
                      }
                      e.target.value = ''
                    }}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,image/*,audio/*,video/*"
                    className="hidden"
                  />

                  {/* Emoji Picker Popover */}
                  {showEmojiPicker && (
                    <div className="absolute bottom-14 left-3 z-50">
                      <EmojiPickerPopover
                        onSelect={insertEmoji}
                        onClose={() => setShowEmojiPicker(false)}
                      />
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      sendMessage()
                    }}
                    className="shrink-0 space-y-2 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                  >
                    <textarea
                      ref={textareaRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          sendMessage()
                          return
                        }
                        if (e.metaKey || e.ctrlKey) {
                          if (e.key === 'b' || e.key === 'B') {
                            e.preventDefault()
                            insertFormat('**', '**', 'bold text')
                          } else if (e.key === 'i' || e.key === 'I') {
                            e.preventDefault()
                            insertFormat('*', '*', 'italic text')
                          } else if (e.key === 'k' || e.key === 'K') {
                            e.preventDefault()
                            const textarea = textareaRef.current
                            const selected = textarea
                              ? textarea.value.substring(
                                  textarea.selectionStart,
                                  textarea.selectionEnd,
                                )
                              : ''
                            setLinkText(selected)
                            setLinkUrl('')
                            setShowLinkModal(true)
                          }
                        }
                      }}
                      onPaste={(e) => {
                        const items = e.clipboardData?.items
                        if (items) {
                          const filesToUpload: File[] = []
                          for (let i = 0; i < items.length; i++) {
                            if (items[i].kind === 'file') {
                              const f = items[i].getAsFile()
                              if (f) filesToUpload.push(f)
                            }
                          }
                          if (filesToUpload.length > 0) {
                            e.preventDefault()
                            handleFileUpload(filesToUpload)
                          }
                        }
                      }}
                      rows={draft.length > 200 ? 8 : 3}
                      placeholder={
                        isDragging
                          ? 'Drop files to attach…'
                          : 'Write a message… (Shift+Enter for new line)'
                      }
                      className="max-h-40 min-h-[4.5rem] w-full resize-y rounded-[11px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-base text-[var(--navy)] md:max-h-96 md:min-h-[5.5rem] md:text-sm outline-none focus:border-[var(--emerald)]"
                    />

                    {/* Toolbar + Send button */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 text-[var(--slate)]">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          title="Attach files"
                          className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertFormat('**', '**', 'bold text')}
                          title="Bold (Cmd/Ctrl+B)"
                          className="hidden rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5 md:flex md:items-center md:justify-center"
                        >
                          <Bold className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => insertFormat('*', '*', 'italic text')}
                          title="Italic (Cmd/Ctrl+I)"
                          className="hidden rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5 md:flex md:items-center md:justify-center"
                        >
                          <Italic className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={insertList}
                          title="Bulleted list"
                          className="hidden rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5 md:flex md:items-center md:justify-center"
                        >
                          <List className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const textarea = textareaRef.current
                            const selected = textarea
                              ? textarea.value.substring(
                                  textarea.selectionStart,
                                  textarea.selectionEnd,
                                )
                              : ''
                            setLinkText(selected)
                            setLinkUrl('')
                            setShowLinkModal(true)
                          }}
                          title="Link (Cmd/Ctrl+K)"
                          className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5"
                        >
                          <LinkIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowEmojiPicker((v) => !v)}
                          title="Emoji"
                          className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors md:h-auto md:w-auto md:p-1.5"
                        >
                          <Smile className="h-4 w-4" />
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={sending || (!draft.trim() && pendingAttachments.length === 0)}
                        className="inline-flex h-11 items-center gap-1.5 md:h-9 rounded-[11px] bg-[var(--navy)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sending ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Sending…
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            Send
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {error && tab === 'messages' && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Starred Messages Drawer */}
      <StarredMessagesDrawer
        isOpen={showStarredDrawer}
        onClose={() => setShowStarredDrawer(false)}
        starredMessages={starredMessages}
        onJumpToMessage={handleScrollToMessage}
        onUnstar={handleToggleStar}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={deleteModal.isOpen}
        canDeleteForEveryone={deleteModal.canDeleteForEveryone}
        onClose={() =>
          setDeleteModal({ isOpen: false, messageId: null, canDeleteForEveryone: false })
        }
        onConfirm={handleConfirmDelete}
      />

      {/* Link Modal */}
      {showLinkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowLinkModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-[var(--navy)]">Insert Link</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                  Link Text
                </label>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Display text"
                  className="h-9 w-full rounded-lg border border-[var(--line)] px-3 text-xs text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">URL</label>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="h-9 w-full rounded-lg border border-[var(--line)] px-3 text-xs text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLinkModal(false)}
                  className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!linkUrl.trim()}
                  onClick={() => {
                    const url = linkUrl.trim()
                    const text = linkText.trim() || url
                    const textarea = textareaRef.current
                    if (textarea) {
                      const start = textarea.selectionStart
                      const end = textarea.selectionEnd
                      const current = textarea.value
                      const linkMd = `[${text}](${url})`
                      const nextVal = current.substring(0, start) + linkMd + current.substring(end)
                      setDraft(nextVal)
                    } else {
                      setDraft((prev) => `${prev} [${text}](${url})`)
                    }
                    setShowLinkModal(false)
                    setLinkUrl('')
                    setLinkText('')
                  }}
                  className="rounded-lg bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
                >
                  Insert
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New conversation dialog */}
      {showNew && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start a new conversation"
          onClick={() => setShowNew(false)}
        >
          <div
            className="w-full max-w-md rounded-[13px] border border-[var(--line)] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-extrabold text-[var(--navy)]">New conversation</h2>
            <p className="mt-0.5 text-sm text-[var(--slate)]">{RECIPIENT_PROMPT[role]}.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                startConversation()
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label
                  htmlFor="new-recipient"
                  className="mb-1 block text-sm font-semibold text-[var(--navy)]"
                >
                  Recipient
                </label>
                {availableRecipients.length === 0 ? (
                  <div className="rounded-[11px] border border-amber-200 bg-amber-50 px-4 py-3">
                    <p className="text-sm font-semibold text-amber-800">No recipients available yet</p>
                    <p className="mt-1 text-sm text-amber-700">
                      Add staff guides under Staff or invite families under Families to start direct
                      messaging.
                    </p>
                    {role === 'operator' && (
                      <div className="mt-2 flex gap-3">
                        <a
                          href="/staff"
                          className="text-sm font-semibold text-[var(--navy)] underline underline-offset-2 hover:text-[var(--navy-hover)]"
                        >
                          Go to Staff
                        </a>
                        <a
                          href="/families"
                          className="text-sm font-semibold text-[var(--navy)] underline underline-offset-2 hover:text-[var(--navy-hover)]"
                        >
                          Go to Families
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <select
                    id="new-recipient"
                    value={newRecipient}
                    onChange={(e) => {
                      const id = e.target.value
                      setNewRecipient(id)
                      const recipient = availableRecipients.find((r) => r.id === id)
                      const fName = firstNameOf(recipient?.name)
                      if (fName) {
                        setNewBody((prev) => fillPlaceholders(prev, { first_name: fName }))
                      }
                    }}
                    required
                    className="h-10 w-full rounded-[11px] border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                  >
                    <option value="" disabled>
                      Choose someone to message
                    </option>
                    {availableRecipients.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.subtitle ? ` — ${r.subtitle}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {role === 'operator' && (
                <TemplateTools
                  kind="message"
                  current={{ body: newBody }}
                  values={{
                    first_name: firstNameOf(availableRecipients.find((r) => r.id === newRecipient)?.name),
                    sender_name: me?.name,
                  }}
                  onApply={(t) => setNewBody(t.body)}
                />
              )}
              <div>
                <label
                  htmlFor="new-body"
                  className="mb-1 block text-sm font-semibold text-[var(--navy)]"
                >
                  Message (optional)
                </label>
                <textarea
                  id="new-body"
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  rows={newBody.length > 200 ? 10 : 3}
                  placeholder="Write your first message…"
                  className="w-full resize-none rounded-[11px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowNew(false)}
                  className="flex-1 rounded-[11px] border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={starting || !newRecipient || availableRecipients.length === 0}
                  className="flex-1 rounded-[11px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {starting ? 'Starting…' : 'Start conversation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
