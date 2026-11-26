'use client'

import React from 'react'
import { Star, X, CornerUpRight, Paperclip, MessageSquare } from 'lucide-react'
import type { Message, ParticipantRole } from '@/lib/messaging'
import { formatMessageTimestamp } from '@/lib/messaging'

const ROLE_LABELS: Record<string, string> = {
  operator: 'Office',
  teacher_guide: 'Guide',
  parent: 'Parent',
  student: 'Student',
}

export interface StarredMessagesDrawerProps {
  isOpen: boolean
  onClose: () => void
  starredMessages: Message[]
  onJumpToMessage: (messageId: string) => void
  onUnstar: (messageId: string) => void
}

export default function StarredMessagesDrawer({
  isOpen,
  onClose,
  starredMessages,
  onJumpToMessage,
  onUnstar,
}: StarredMessagesDrawerProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-labelledby="starred-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--line)] bg-white shadow-2xl sm:w-[26rem]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            <div>
              <h2 id="starred-drawer-title" className="text-base font-bold text-[var(--navy)]">
                Starred Messages
              </h2>
              <p className="text-xs text-[var(--slate)]">
                {starredMessages.length} starred {starredMessages.length === 1 ? 'message' : 'messages'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors"
            aria-label="Close starred messages"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--bg)]">
          {starredMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                <Star className="h-6 w-6 fill-amber-300" />
              </div>
              <p className="text-sm font-bold text-[var(--navy)]">No starred messages yet</p>
              <p className="mt-1 text-xs text-[var(--slate)] max-w-xs">
                Star important messages from the message action bar to save them here for quick access.
              </p>
            </div>
          ) : (
            starredMessages.map((m) => (
              <div
                key={m.id}
                className="rounded-[12px] border border-[var(--line)] bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--navy)]">
                      <span className="truncate">{m.sender_name}</span>
                      <span className="rounded-full bg-[var(--bg-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--slate)]">
                        {ROLE_LABELS[m.sender_role] || 'Member'}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--slate-light)]">
                      {formatMessageTimestamp(m.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnstar(m.id)}
                    className="rounded p-1 text-amber-500 hover:bg-amber-50 transition-colors"
                    title="Remove star"
                    aria-label="Remove star"
                  >
                    <Star className="h-4 w-4 fill-amber-400" />
                  </button>
                </div>

                {/* Quoted preview if message was a reply */}
                {m.reply_preview && (
                  <div className="mb-2 rounded border-l-2 border-[var(--navy)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs text-[var(--slate)]">
                    <span className="font-semibold text-[var(--navy)]">
                      {m.reply_preview.sender_name}:
                    </span>{' '}
                    <span className="truncate">{m.reply_preview.body}</span>
                  </div>
                )}

                {/* Message body */}
                <p className="text-xs leading-relaxed text-[var(--navy)] line-clamp-4">
                  {m.body || (m.attachments?.length ? 'Sent an attachment' : '')}
                </p>

                {/* Attachments preview */}
                {m.attachments && m.attachments.length > 0 && (
                  <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[var(--slate)]">
                    <Paperclip className="h-3 w-3" />
                    <span>
                      {m.attachments.length} {m.attachments.length === 1 ? 'attachment' : 'attachments'}
                    </span>
                  </div>
                )}

                {/* Jump to message action */}
                <div className="mt-3 flex justify-end border-t border-[var(--line)] pt-2">
                  <button
                    type="button"
                    onClick={() => onJumpToMessage(m.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors"
                  >
                    <CornerUpRight className="h-3.5 w-3.5" />
                    Jump to message
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
