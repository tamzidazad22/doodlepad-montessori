'use client'

import { useEffect, useRef, useState } from 'react'

export interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void
  onClose: () => void
  className?: string
}

interface EmojiCategory {
  id: string
  label: string
  icon: string
  emojis: string[]
}

const CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys & Emotions',
    icon: '😊',
    emojis: ['😊', '😂', '🥰', '👍', '🙌', '👏', '🎉', '❤️', '💡', '⭐', '😃', '😍', '🔥', '🌟', '🙏'],
  },
  {
    id: 'hands',
    label: 'Hands & Gestures',
    icon: '👋',
    emojis: ['👋', '👍', '👎', '🤝', '🙏', '✌️', '👏', '✍️', '💪', '👌', '🙌', '👊', '🤞'],
  },
  {
    id: 'school',
    label: 'School & Education',
    icon: '📚',
    emojis: ['📚', '✏️', '📝', '🎨', '🎒', '🏫', '🔬', '📐', '📖', '🏆', '🎓', '🧩', '🧪', '📌', '📎'],
  },
  {
    id: 'objects',
    label: 'Objects & Media',
    icon: '📎',
    emojis: ['📎', '📷', '🎵', '📹', '📅', '⏰', '🔔', '📢', '💬', '💻', '📱', '✉️', '📦'],
  },
  {
    id: 'hearts',
    label: 'Hearts & Status',
    icon: '❤️',
    emojis: ['❤️', '💙', '💚', '💛', '✅', '⚠️', 'ℹ️', '🌟', '💯', '🎯', '🟢', '🟡', '🔴'],
  },
]

export default function EmojiPickerPopover({
  onSelect,
  onClose,
  className = '',
}: EmojiPickerPopoverProps) {
  const [activeCategory, setActiveCategory] = useState(CATEGORIES[0].id)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const currentCategory = CATEGORIES.find((c) => c.id === activeCategory) || CATEGORIES[0]

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Emoji Picker"
      className={`z-50 w-72 rounded-[13px] border border-[var(--line)] bg-white p-3 shadow-lg ${className}`}
    >
      {/* Category Tabs */}
      <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 mb-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            title={cat.label}
            className={`rounded-lg px-2 py-1 text-base transition-colors ${
              activeCategory === cat.id
                ? 'bg-[var(--bg-soft)] text-[var(--navy)] ring-1 ring-[var(--line)]'
                : 'text-gray-500 hover:bg-[var(--bg-soft)] hover:text-gray-800'
            }`}
          >
            {cat.icon}
          </button>
        ))}
      </div>

      {/* Category Title */}
      <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--slate)]">
        {currentCategory.label}
      </div>

      {/* Emoji Grid */}
      <div className="grid grid-cols-5 gap-1.5 p-1 max-h-44 overflow-y-auto">
        {currentCategory.emojis.map((emoji, index) => (
          <button
            key={`${emoji}-${index}`}
            type="button"
            onClick={() => onSelect(emoji)}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-xl hover:bg-[var(--bg-soft)] active:scale-95 transition-transform"
            aria-label={`Select ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}
