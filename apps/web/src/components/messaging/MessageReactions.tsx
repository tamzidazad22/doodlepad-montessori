'use client'

import React from 'react'

export interface MessageReactionsProps {
  reactions?: Record<string, string[]> | null
  currentUserId?: string
  userNameMap?: Record<string, string>
  onToggleReaction: (emoji: string) => void
  onOpenPicker: () => void
  outgoing?: boolean
}

export function formatReactionTooltip(
  userIds: string[],
  currentUserId?: string,
  userNameMap: Record<string, string> = {},
): string {
  if (!userIds || userIds.length === 0) return ''

  const names = userIds.map((uid) => {
    if (currentUserId && uid === currentUserId) return 'You'
    return userNameMap[uid] || 'Member'
  })

  // Put 'You' first if present
  const sortedNames = [...names].sort((a, b) => {
    if (a === 'You') return -1
    if (b === 'You') return 1
    return 0
  })

  if (sortedNames.length === 1) {
    return sortedNames[0]
  }
  if (sortedNames.length === 2) {
    return `${sortedNames[0]} and ${sortedNames[1]}`
  }
  if (sortedNames.length === 3) {
    return `${sortedNames[0]}, ${sortedNames[1]}, and ${sortedNames[2]}`
  }
  return `${sortedNames[0]}, ${sortedNames[1]}, and ${sortedNames.length - 2} others`
}

export default function MessageReactions({
  reactions,
  currentUserId,
  userNameMap = {},
  onToggleReaction,
  onOpenPicker,
  outgoing = false,
}: MessageReactionsProps) {
  if (!reactions) return null

  const entries = Object.entries(reactions).filter(
    ([, uids]) => Array.isArray(uids) && uids.length > 0,
  )

  if (entries.length === 0) return null

  return (
    <div
      className={`mt-1 flex flex-wrap items-center gap-1.5 ${
        outgoing ? 'justify-end' : 'justify-start'
      }`}
    >
      {entries.map(([emoji, userIds]) => {
        const hasReacted = Boolean(currentUserId && userIds.includes(currentUserId))
        const tooltip = formatReactionTooltip(userIds, currentUserId, userNameMap)

        return (
          <button
            key={emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleReaction(emoji)
            }}
            title={tooltip}
            aria-label={`${tooltip} reacted with ${emoji}`}
            className={`group inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors ${
              hasReacted
                ? 'border border-blue-400 bg-blue-50/90 text-blue-900 shadow-xs'
                : 'border border-[var(--line)] bg-white text-[var(--slate)] hover:border-gray-300 hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]'
            }`}
          >
            <span className="text-xs transition-transform group-hover:scale-110">{emoji}</span>
            <span
              className={`text-[11px] font-semibold ${
                hasReacted ? 'text-blue-900' : 'text-[var(--navy)]'
              }`}
            >
              {userIds.length}
            </span>
          </button>
        )
      })}

      {/* Quick Add reaction button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onOpenPicker()
        }}
        title="Add reaction"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-dashed border-[var(--line)] bg-white/70 text-xs text-[var(--slate)] transition-colors hover:border-gray-400 hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
        aria-label="Add reaction"
      >
        +
      </button>
    </div>
  )
}
