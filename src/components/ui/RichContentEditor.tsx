'use client'

import * as React from 'react'
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Link2,
  Image as ImageIcon,
  Paperclip,
  SquarePlay,
  AlertTriangle,
  Info,
  PartyPopper,
  Minus,
  Eye,
  Edit3,
  Loader2,
  X,
  Upload,
} from 'lucide-react'
import {
  extractYouTubeId,
  extractLoomId,
  formatAttachmentDirective,
  formatFileSize,
} from '@/lib/rich-content'
import { RichContentRenderer } from './RichContentRenderer'
import { cn } from '@/lib/utils'

export interface RichContentEditorProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxLength?: number
  minHeight?: string
  className?: string
  label?: string
  disabled?: boolean
}

type ModalType = 'link' | 'image' | 'attachment' | 'video' | 'callout' | null

export function RichContentEditor({
  value = '',
  onChange,
  placeholder = 'Write an announcement or newsletter update... Use rich formatting, callouts, videos, or attachments.',
  maxLength,
  minHeight = '280px',
  className,
  label,
  disabled = false,
}: RichContentEditorProps) {
  const [activeTab, setActiveTab] = React.useState<'edit' | 'preview'>('edit')
  const [activeModal, setActiveModal] = React.useState<ModalType>(null)
  const [isUploading, setIsUploading] = React.useState(false)

  // Dialog form states
  const [linkUrl, setLinkUrl] = React.useState('')
  const [linkText, setLinkText] = React.useState('')
  const [imageUrl, setImageUrl] = React.useState('')
  const [imageCaption, setImageCaption] = React.useState('')
  const [videoUrl, setVideoUrl] = React.useState('')
  const [attachmentName, setAttachmentName] = React.useState('')
  const [attachmentSize, setAttachmentSize] = React.useState('')
  const [attachmentUrl, setAttachmentUrl] = React.useState('')

  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  // -------------------------------------------------------------------------
  // Selection and Text Insertion Helpers
  // -------------------------------------------------------------------------

  const insertAtCursor = React.useCallback(
    (prefix: string, suffix: string = '', defaultText: string = '') => {
      const textarea = textareaRef.current
      if (!textarea) return

      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const current = textarea.value
      const selected = current.slice(start, end)
      const insertion = selected || defaultText

      const nextValue =
        current.slice(0, start) + prefix + insertion + suffix + current.slice(end)

      onChange(nextValue)

      setTimeout(() => {
        textarea.focus()
        const newCursorStart = start + prefix.length
        const newCursorEnd = newCursorStart + insertion.length
        textarea.setSelectionRange(newCursorStart, newCursorEnd)
      }, 0)
    },
    [onChange],
  )

  const insertBlock = React.useCallback(
    (blockText: string) => {
      const textarea = textareaRef.current
      if (!textarea) return

      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const current = textarea.value

      const needsLeadingNewline = start > 0 && current[start - 1] !== '\n'
      const needsTrailingNewline = end < current.length && current[end] !== '\n'

      const prefix = needsLeadingNewline ? '\n\n' : ''
      const suffix = needsTrailingNewline ? '\n\n' : '\n'

      const nextValue =
        current.slice(0, start) + prefix + blockText + suffix + current.slice(end)

      onChange(nextValue)

      setTimeout(() => {
        textarea.focus()
        const nextPos = start + prefix.length + blockText.length + suffix.length
        textarea.setSelectionRange(nextPos, nextPos)
      }, 0)
    },
    [onChange],
  )

  // -------------------------------------------------------------------------
  // Keyboard Shortcuts & Smart Paste
  // -------------------------------------------------------------------------

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isMac = typeof window !== 'undefined' && navigator.platform.toUpperCase().includes('MAC')
    const modifier = isMac ? e.metaKey : e.ctrlKey

    if (!modifier) return

    if (e.key === 'b' || e.key === 'B') {
      e.preventDefault()
      insertAtCursor('**', '**', 'bold text')
    } else if (e.key === 'i' || e.key === 'I') {
      e.preventDefault()
      insertAtCursor('*', '*', 'italic text')
    } else if (e.key === 'u' || e.key === 'U') {
      e.preventDefault()
      insertAtCursor('<u>', '</u>', 'underlined text')
    } else if (e.key === 'k' || e.key === 'K') {
      e.preventDefault()
      const textarea = textareaRef.current
      const selected = textarea ? textarea.value.slice(textarea.selectionStart, textarea.selectionEnd) : ''
      setLinkText(selected)
      setLinkUrl('')
      setActiveModal('link')
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text')?.trim()
    if (!pasted) return

    const textarea = textareaRef.current
    if (!textarea) return

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const hasSelection = start !== end
    const selected = textarea.value.slice(start, end)

    // 1. YouTube smart paste
    const ytId = extractYouTubeId(pasted)
    if (ytId && !hasSelection) {
      e.preventDefault()
      insertBlock(`[embed:youtube](${pasted})`)
      return
    }

    // 2. Loom smart paste
    const loomId = extractLoomId(pasted)
    if (loomId && !hasSelection) {
      e.preventDefault()
      insertBlock(`[embed:loom](${pasted})`)
      return
    }

    // 3. Paste URL over selected text -> make link
    if (hasSelection && /^https?:\/\/[^\s]+$/i.test(pasted)) {
      e.preventDefault()
      insertAtCursor(`[`, `](${pasted})`, selected)
      return
    }
  }

  // -------------------------------------------------------------------------
  // File Upload Handlers
  // -------------------------------------------------------------------------

  const handleFileUpload = async (file: File, type: 'image' | 'attachment') => {
    setIsUploading(true)
    try {
      // 1. Try server endpoint
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/announcements/attachments', {
        method: 'POST',
        body: formData,
      })

      const json = await res.json().catch(() => ({}))

      if (res.ok && json?.data?.url) {
        if (type === 'image') {
          setImageUrl(json.data.url)
          if (!imageCaption) setImageCaption(file.name.replace(/\.[^/.]+$/, ''))
        } else {
          setAttachmentUrl(json.data.url)
          setAttachmentName(json.data.name || file.name)
          setAttachmentSize(json.data.formattedSize || formatFileSize(file.size))
        }
        return
      }
    } catch {
      // Fallback below
    } finally {
      setIsUploading(false)
    }

    // 2. Fallback: Base64 data URL for offline / local preview
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      if (type === 'image') {
        setImageUrl(dataUrl)
        if (!imageCaption) setImageCaption(file.name.replace(/\.[^/.]+$/, ''))
      } else {
        setAttachmentUrl(dataUrl)
        setAttachmentName(file.name)
        setAttachmentSize(formatFileSize(file.size))
      }
    }
    reader.readAsDataURL(file)
  }

  // -------------------------------------------------------------------------
  // Modal Confirmations
  // -------------------------------------------------------------------------

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault()
    if (!linkUrl) return
    const text = linkText.trim() || linkUrl.trim()
    insertAtCursor(`[${text}](`, `)`, linkUrl.trim())
    setActiveModal(null)
    setLinkUrl('')
    setLinkText('')
  }

  const handleAddImage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!imageUrl) return
    const caption = imageCaption.trim()
    insertBlock(`![${caption}](${imageUrl.trim()})`)
    setActiveModal(null)
    setImageUrl('')
    setImageCaption('')
  }

  const handleAddAttachment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!attachmentUrl) return
    const name = attachmentName.trim() || 'Document'
    const size = attachmentSize.trim() || 'File'
    insertBlock(formatAttachmentDirective(name, size, attachmentUrl.trim()))
    setActiveModal(null)
    setAttachmentName('')
    setAttachmentSize('')
    setAttachmentUrl('')
  }

  const handleAddVideo = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanUrl = videoUrl.trim()
    if (!cleanUrl) return

    const ytId = extractYouTubeId(cleanUrl)
    if (ytId) {
      insertBlock(`[embed:youtube](${cleanUrl})`)
    } else {
      const loomId = extractLoomId(cleanUrl)
      if (loomId) {
        insertBlock(`[embed:loom](${cleanUrl})`)
      } else {
        insertBlock(`[embed:youtube](${cleanUrl})`)
      }
    }
    setActiveModal(null)
    setVideoUrl('')
  }

  const charCount = (value || '').length
  const isNearLimit = maxLength ? charCount > maxLength * 0.9 : false
  const isOverLimit = maxLength ? charCount > maxLength : false

  return (
    <div className={cn('rich-content-editor flex flex-col', className)}>
      {label ? (
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-sm font-bold text-[var(--navy)]">{label}</label>
          {maxLength ? (
            <span
              className={cn(
                'text-xs font-semibold',
                isOverLimit
                  ? 'text-red-600'
                  : isNearLimit
                    ? 'text-amber-600'
                    : 'text-[var(--slate)]',
              )}
            >
              {charCount.toLocaleString()} / {maxLength.toLocaleString()} chars
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-xl border-2 border-[var(--navy)] bg-white shadow-[3px_3px_0_var(--navy)] overflow-hidden flex flex-col">
        {/* Navigation Tabs Header */}
        <div className="flex items-center justify-between border-b-2 border-[var(--navy)] bg-[var(--bg-soft)] px-3 py-2">
          {/* Edit / Preview Tabs */}
          <div className="inline-flex rounded-lg border border-[var(--navy)] p-0.5 bg-white">
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-md transition-all',
                activeTab === 'edit'
                  ? 'bg-[var(--navy)] text-white shadow-xs'
                  : 'text-[var(--slate)] hover:text-[var(--navy)]',
              )}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-md transition-all',
                activeTab === 'preview'
                  ? 'bg-[var(--navy)] text-white shadow-xs'
                  : 'text-[var(--slate)] hover:text-[var(--navy)]',
              )}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Parent Preview</span>
            </button>
          </div>

          {!label && maxLength ? (
            <span
              className={cn(
                'text-xs font-semibold px-2 py-0.5 rounded border',
                isOverLimit
                  ? 'bg-red-50 text-red-600 border-red-200'
                  : 'bg-white text-[var(--slate)] border-[var(--line)]',
              )}
            >
              {charCount.toLocaleString()} / {maxLength.toLocaleString()}
            </span>
          ) : null}
        </div>

        {/* Toolbar (Visible only in Edit tab) */}
        {activeTab === 'edit' ? (
          <div className="flex flex-wrap items-center gap-1 p-2 bg-white border-b border-[var(--line)] text-[var(--navy)]">
            {/* Formatting Group */}
            <div className="flex items-center gap-0.5 pr-1 border-r border-[var(--line)]">
              <button
                type="button"
                onClick={() => insertAtCursor('**', '**', 'bold text')}
                title="Bold (⌘+B)"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Bold className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('*', '*', 'italic text')}
                title="Italic (⌘+I)"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Italic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('<u>', '</u>', 'underlined text')}
                title="Underline (⌘+U)"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <UnderlineIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('~~', '~~', 'strikethrough text')}
                title="Strikethrough"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Strikethrough className="h-4 w-4" />
              </button>
            </div>

            {/* Headings */}
            <div className="flex items-center gap-0.5 px-1 border-r border-[var(--line)]">
              <button
                type="button"
                onClick={() => insertBlock('## Heading 2')}
                title="Heading 2"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Heading2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertBlock('### Heading 3')}
                title="Heading 3"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Heading3 className="h-4 w-4" />
              </button>
            </div>

            {/* Lists */}
            <div className="flex items-center gap-0.5 px-1 border-r border-[var(--line)]">
              <button
                type="button"
                onClick={() => insertBlock('- First bullet item\n- Second bullet item')}
                title="Bullet List"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertBlock('1. First numbered step\n2. Second numbered step')}
                title="Numbered List"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <ListOrdered className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => insertBlock('---')}
                title="Divider line"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>

            {/* Callouts */}
            <div className="flex items-center gap-1 px-1 border-r border-[var(--line)]">
              <button
                type="button"
                onClick={() =>
                  insertBlock('> [!NOTE]\n> Please remember to pack a healthy lunch.')
                }
                title="Info / Reminder Callout"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition-colors"
              >
                <Info className="h-3 w-3 text-sky-600" />
                <span>Notice</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  insertBlock('> [!WARNING]\n> Severe weather alert: Early dismissal at 1:00 PM today.')
                }
                title="Important / Warning Callout"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors"
              >
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                <span>Alert</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  insertBlock('> [!SUCCESS]\n> Congratulations to our robotics team for winning 1st place!')
                }
                title="Celebration Callout"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors"
              >
                <PartyPopper className="h-3 w-3 text-[var(--emerald)]" />
                <span>Celebrate</span>
              </button>
            </div>

            {/* Media & Embed Modals */}
            <div className="flex items-center gap-0.5 pl-1">
              <button
                type="button"
                onClick={() => {
                  const textarea = textareaRef.current
                  const selected = textarea
                    ? textarea.value.slice(textarea.selectionStart, textarea.selectionEnd)
                    : ''
                  setLinkText(selected)
                  setLinkUrl('')
                  setActiveModal('link')
                }}
                title="Insert Link (⌘+K)"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Link2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setImageUrl('')
                  setImageCaption('')
                  setActiveModal('image')
                }}
                title="Insert Photo / Image"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <ImageIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setAttachmentName('')
                  setAttachmentSize('')
                  setAttachmentUrl('')
                  setActiveModal('attachment')
                }}
                title="Attach Document / PDF"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-[var(--navy)] transition-colors"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setVideoUrl('')
                  setActiveModal('video')
                }}
                title="Embed YouTube or Loom Video"
                className="p-1.5 rounded hover:bg-[var(--bg-soft)] text-red-600 transition-colors"
              >
                <SquarePlay className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Content Area */}
        {activeTab === 'edit' ? (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder}
            disabled={disabled}
            style={{ minHeight }}
            className="w-full p-4 text-sm md:text-[15px] leading-relaxed text-[var(--navy)] placeholder:text-[var(--slate-light)] focus:outline-none resize-y font-normal bg-white"
          />
        ) : (
          <div
            style={{ minHeight }}
            className="p-6 bg-[var(--bg)] overflow-y-auto"
          >
            <div className="max-w-2xl mx-auto rounded-xl border-2 border-[var(--navy)] bg-white p-6 shadow-[3px_3px_0_var(--navy)]">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--line)]">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--emerald-dark)] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Parent View Preview
                </span>
                <span className="text-xs text-[var(--slate)] font-medium">
                  Matches mobile & portal displays
                </span>
              </div>

              {value.trim() ? (
                <RichContentRenderer content={value} />
              ) : (
                <div className="py-12 text-center text-sm text-[var(--slate)]">
                  <p className="font-semibold text-[var(--navy)] mb-1">Preview is currently empty</p>
                  <p>Switch back to the Edit tab to write an announcement, add pictures, or embed links.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ----------------------------------------------------------------- */}
      {/* Dialog: Insert Link */}
      {/* ----------------------------------------------------------------- */}
      {activeModal === 'link' ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border-2 border-[var(--navy)] bg-white p-5 shadow-[5px_5px_0_var(--navy)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)] mb-4">
              <h3 className="font-bold text-base text-[var(--navy)]">Insert Link</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-[var(--slate)] hover:text-[var(--navy)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddLink} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Link Text (Optional)
                </label>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="e.g. Science Fair Registration"
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Destination URL
                </label>
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com/form"
                  autoFocus
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-3 py-1.5 text-xs font-bold rounded-[7px] border border-[var(--line)] text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold rounded-[7px] bg-[var(--navy)] text-white border-2 border-[var(--navy)] shadow-[2px_2px_0_var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all"
                >
                  Insert Link
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* ----------------------------------------------------------------- */}
      {/* Dialog: Insert Image */}
      {/* ----------------------------------------------------------------- */}
      {activeModal === 'image' ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border-2 border-[var(--navy)] bg-white p-5 shadow-[5px_5px_0_var(--navy)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)] mb-4">
              <h3 className="font-bold text-base text-[var(--navy)]">Add Image / Photo</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-[var(--slate)] hover:text-[var(--navy)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddImage} className="space-y-3">
              {/* File upload box */}
              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Upload Image
                </label>
                <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-[var(--line)] rounded-xl hover:border-[var(--navy)] bg-[var(--bg)] hover:bg-white cursor-pointer transition-colors">
                  {isUploading ? (
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--navy)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--emerald)]" />
                      <span>Uploading photo...</span>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-6 w-6 text-[var(--slate)] mb-1" />
                      <span className="text-xs font-bold text-[var(--navy)]">
                        Click or drag photo here
                      </span>
                      <span className="text-[11px] text-[var(--slate)]">
                        PNG, JPG, WebP up to 15 MB
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleFileUpload(file, 'image')
                    }}
                  />
                </label>
              </div>

              <div className="text-center text-xs text-[var(--slate-light)] font-bold uppercase my-1">
                — OR ENTER URL —
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  required
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/photo.jpg or data:..."
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  placeholder="e.g. Students experimenting in science lab"
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-3 py-1.5 text-xs font-bold rounded-[7px] border border-[var(--line)] text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!imageUrl}
                  className="px-4 py-1.5 text-xs font-bold rounded-[7px] bg-[var(--navy)] text-white border-2 border-[var(--navy)] shadow-[2px_2px_0_var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all disabled:opacity-50"
                >
                  Insert Photo
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* ----------------------------------------------------------------- */}
      {/* Dialog: Insert Attachment */}
      {/* ----------------------------------------------------------------- */}
      {activeModal === 'attachment' ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border-2 border-[var(--navy)] bg-white p-5 shadow-[5px_5px_0_var(--navy)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)] mb-4">
              <h3 className="font-bold text-base text-[var(--navy)]">Attach Document / PDF</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-[var(--slate)] hover:text-[var(--navy)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddAttachment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  Upload File
                </label>
                <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-[var(--line)] rounded-xl hover:border-[var(--navy)] bg-[var(--bg)] hover:bg-white cursor-pointer transition-colors">
                  {isUploading ? (
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--navy)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--emerald)]" />
                      <span>Uploading document...</span>
                    </div>
                  ) : (
                    <>
                      <Paperclip className="h-6 w-6 text-[var(--slate)] mb-1" />
                      <span className="text-xs font-bold text-[var(--navy)]">
                        Select file from computer
                      </span>
                      <span className="text-[11px] text-[var(--slate)]">
                        PDF, Word, Excel, PowerPoint, ZIP (max 15 MB)
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleFileUpload(file, 'attachment')
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  File Display Name
                </label>
                <input
                  type="text"
                  required
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="e.g. Field-Trip-Permission-Slip.pdf"
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                    File Size Badge
                  </label>
                  <input
                    type="text"
                    required
                    value={attachmentSize}
                    onChange={(e) => setAttachmentSize(e.target.value)}
                    placeholder="e.g. 240 KB"
                    className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                    Download URL
                  </label>
                  <input
                    type="text"
                    required
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="https://... or data:..."
                    className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-3 py-1.5 text-xs font-bold rounded-[7px] border border-[var(--line)] text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!attachmentUrl}
                  className="px-4 py-1.5 text-xs font-bold rounded-[7px] bg-[var(--navy)] text-white border-2 border-[var(--navy)] shadow-[2px_2px_0_var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all disabled:opacity-50"
                >
                  Add Attachment
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* ----------------------------------------------------------------- */}
      {/* Dialog: Embed Video (YouTube / Loom) */}
      {/* ----------------------------------------------------------------- */}
      {activeModal === 'video' ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border-2 border-[var(--navy)] bg-white p-5 shadow-[5px_5px_0_var(--navy)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)] mb-4">
              <h3 className="font-bold text-base text-[var(--navy)]">Embed Video</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 text-[var(--slate)] hover:text-[var(--navy)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddVideo} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[var(--navy)] mb-1">
                  YouTube or Loom Video URL
                </label>
                <input
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://loom.com/share/..."
                  autoFocus
                  className="w-full px-3 py-2 text-sm rounded-[7px] border border-[var(--line)] focus:outline-none focus:border-[var(--navy)]"
                />
                <p className="text-[11px] text-[var(--slate)] mt-1">
                  Supports YouTube videos, YouTube Shorts, youtu.be, and Loom recordings.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-3 py-1.5 text-xs font-bold rounded-[7px] border border-[var(--line)] text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!videoUrl}
                  className="px-4 py-1.5 text-xs font-bold rounded-[7px] bg-[var(--navy)] text-white border-2 border-[var(--navy)] shadow-[2px_2px_0_var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all disabled:opacity-50"
                >
                  Embed Video
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
