'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MessageSquare, Plus, Send, ArrowLeft, Megaphone } from 'lucide-react'
import type {
  ConversationWithMeta,
  Message,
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

export default function ChatWorkspace({ role, announcementsSlot, title, subtitle, view, announcementsHref }: Props) {
  const router = useRouter()
  const [localTab, setTab] = useState<'messages' | 'announcements'>('messages')
  const tab = view ?? localTab
  const openAnnouncements = () => (view && announcementsHref ? router.push(announcementsHref) : setTab('announcements'))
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

  const [showNew, setShowNew] = useState(false)
  const [newRecipient, setNewRecipient] = useState('')
  const [newBody, setNewBody] = useState('')
  const [starting, setStarting] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/conversations')
      const data = await res.json()
      if (res.ok) {
        setConversations(data.conversations || [])
        setRecipients(data.recipients || [])
        setMe(data.me || null)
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

  const openConversation = useCallback(
    async (id: string) => {
      setActiveId(id)
      setError('')
      setLoadingThread(true)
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
    },
    [],
  )

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loadingThread])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  )

  const sendMessage = useCallback(async () => {
    let body = draft.trim()
    if (!body || !activeId || !me) return
    const activeConv = conversations.find((c) => c.id === activeId)
    const activeRecipient = activeConv?.otherParticipants?.[0]
    if (activeRecipient) {
      body = fillPlaceholders(body, {
        first_name: firstNameOf(activeRecipient.name),
        sender_name: me?.name,
      }).trim()
    }
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: activeId, body }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'That message did not send. Try again.')
        return
      }
      setMessages((prev) => [...prev, data.message as Message])
      setDraft('')
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === activeId
              ? {
                  ...c,
                  lastMessagePreview: body.slice(0, 120),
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
  }, [draft, activeId, me, conversations])

  const startConversation = useCallback(async () => {
    if (!newRecipient) return
    const recipient = recipients.find((r) => r.id === newRecipient)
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
  }, [newRecipient, newBody, recipients, me, loadConversations, openConversation])

  const totalUnread = conversations.reduce((n, c) => n + c.unreadCount, 0)

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--navy)]">
          {title ?? 'Messages'}
        </h1>
        {subtitle && <p className="mt-0.5 text-sm text-[var(--slate)]">{subtitle}</p>}
      </div>

      {/* Tabs: real conversations and the school broadcast announcements. */}
      {!view && (
      <div
        role="tablist"
        aria-label="Messages and announcements"
        className="mb-6 inline-flex rounded-[11px] border border-[var(--line)] bg-[var(--bg-soft)] p-1"
      >
        <button
          role="tab"
          aria-selected={tab === 'messages'}
          onClick={() => setTab('messages')}
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-sm font-semibold transition-colors ${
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
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-sm font-semibold transition-colors ${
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
        <div className="grid min-h-[32rem] grid-cols-1 overflow-hidden rounded-[13px] border border-[var(--line)] bg-white md:grid-cols-[20rem_1fr]">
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
                disabled={recipients.length === 0}
                title={
                  recipients.length === 0
                    ? role === 'operator'
                      ? 'Add staff guides or families to start messaging'
                      : 'No recipients available yet'
                    : undefined
                }
                className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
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
                    const meta = other && ROLE_META[other.role] ? ROLE_META[other.role] : ROLE_META.operator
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
          <section className={`flex flex-col ${activeId ? 'flex' : 'hidden md:flex'}`}>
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
                <header className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3">
                  <button
                    onClick={() => setActiveId(null)}
                    className="rounded-md p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] md:hidden"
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
                </header>

                <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[var(--bg)] px-4 py-5">
                  {loadingThread ? (
                    <p className="text-center text-sm text-[var(--slate)]">Loading messages…</p>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-sm text-[var(--slate)]">
                      No messages yet. Say hello to start the conversation.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const outgoing = me ? m.sender_id === me.id : false
                      const meta = ROLE_META[(m.sender_role as ParticipantRole) ?? 'operator'] ??
                        ROLE_META.operator
                      return (
                        <div
                          key={m.id}
                          className={`flex ${outgoing ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-[78%] ${outgoing ? 'items-end' : 'items-start'}`}>
                            {!outgoing && (
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--navy)]">
                                {m.sender_name}
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                              </p>
                            )}
                            <div
                              className={`rounded-[13px] px-3.5 py-2.5 text-sm leading-6 ${
                                outgoing
                                  ? 'bg-[var(--navy)] text-white'
                                  : 'border border-[var(--line)] bg-white text-[var(--navy)]'
                              }`}
                            >
                              <p className="whitespace-pre-line">{m.body}</p>
                            </div>
                            <p
                              className={`mt-1 text-[11px] text-[var(--slate-light)] ${
                                outgoing ? 'text-right' : 'text-left'
                              }`}
                            >
                              {formatMessageTimestamp(m.created_at)}
                            </p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <div className="border-t border-[var(--line)]">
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
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      sendMessage()
                    }}
                    className="flex items-end gap-2 p-3"
                  >
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          sendMessage()
                        }
                      }}
                      rows={1}
                      placeholder="Write a message…"
                      className="max-h-32 min-h-[2.5rem] flex-1 resize-none rounded-[11px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-[11px] bg-[var(--navy)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Send
                    </button>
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
                <select
                  id="new-recipient"
                  value={newRecipient}
                  onChange={(e) => {
                    const id = e.target.value
                    setNewRecipient(id)
                    const recipient = recipients.find((r) => r.id === id)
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
                  {recipients.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.subtitle ? ` — ${r.subtitle}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {role === 'operator' && (
                <TemplateTools
                  kind="message"
                  current={{ body: newBody }}
                  values={{
                    first_name: firstNameOf(recipients.find((r) => r.id === newRecipient)?.name),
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
                  disabled={starting || !newRecipient}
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
