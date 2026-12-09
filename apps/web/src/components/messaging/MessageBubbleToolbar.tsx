'use client'

import React, { useState } from 'react'
import { Smile, Reply, Star, Copy, Check, Pencil, Trash2 } from 'lucide-react'
import type { Message } from '@/lib/messaging'

const QUICK_EMOJIS = ['👍', '❤️', '😊', '🎉', '👏', '❓']

export interface MessageBubbleToolbarProps {
  message: Message
  outgoing: boolean
  isMe: boolean
  isStarred: boolean
  onQuickReaction: (emoji: string) => void
  onOpenEmojiPicker: () => void
  onReply: () => void
  onToggleStar: () => void
  onCopy: () => void
  onEdit: () => void
  onDelete: () => void
  className?: string
}

export default function MessageBubbleToolbar({
  message,
  outgoing,
  isMe,
  isStarred,
  onQuickReaction,
  onOpenEmojiPicker,
  onReply,
  onToggleStar,
  onCopy,
  onEdit,
  onDelete,
  className = '',
}: MessageBubbleToolbarProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    onCopy()
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Do not show toolbar if message has been deleted
  if (message.deleted_at) {
    return null
  }

  return (
    <div
      role="toolbar"
      aria-label="Message actions"
      className={`absolute -top-3.5 z-20 flex items-center gap-0.5 rounded-full border border-[var(--line)] bg-white/95 px-1.5 py-0.5 shadow-md backdrop-blur-sm transition-all duration-150 ${
        outgoing ? 'right-2' : 'left-2'
      } ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Quick Reaction Emojis */}
      <div className="flex items-center gap-0.5 pr-0.5">
        {QUICK_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onQuickReaction(emoji)}
            title={`React with ${emoji}`}
            className="flex h-6 w-6 items-center justify-center rounded-full text-xs transition-transform hover:scale-125 hover:bg-[var(--bg-soft)] active:scale-95"
            aria-label={`React ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Full Emoji Picker Button */}
      <button
        type="button"
        onClick={onOpenEmojiPicker}
        title="Add reaction"
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
        aria-label="More emoji reactions"
      >
        <Smile className="h-3.5 w-3.5" />
      </button>

      {/* Divider */}
      <div className="mx-0.5 h-3.5 w-px bg-[var(--line)]" aria-hidden="true" />

      {/* Reply button */}
      <button
        type="button"
        onClick={onReply}
        title="Reply"
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
        aria-label="Reply to message"
      >
        <Reply className="h-3.5 w-3.5" />
      </button>

      {/* Star button */}
      <button
        type="button"
        onClick={onToggleStar}
        title={isStarred ? 'Unstar message' : 'Star message'}
        className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-soft)] ${
          isStarred ? 'text-amber-500' : 'text-[var(--slate)] hover:text-amber-500'
        }`}
        aria-label={isStarred ? 'Unstar message' : 'Star message'}
      >
        <Star className={`h-3.5 w-3.5 ${isStarred ? 'fill-amber-400' : ''}`} />
      </button>

      {/* Copy text button */}
      <button
        type="button"
        onClick={handleCopy}
        title={copied ? 'Copied!' : 'Copy message text'}
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
        aria-label="Copy message text"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Edit button (only if own message and not deleted) */}
      {isMe && !message.deleted_at && (
        <button
          type="button"
          onClick={onEdit}
          title="Edit message"
          className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--slate)] transition-colors hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
          aria-label="Edit message"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Delete button */}
      <button
        type="button"
        onClick={onDelete}
        title="Delete message"
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--slate)] transition-colors hover:bg-red-50 hover:text-red-600"
        aria-label="Delete message"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
