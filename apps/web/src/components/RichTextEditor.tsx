'use client'

import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { safeHref, sanitizeRichHtml } from '@/lib/rich-text'

// Small rich text box: bold, italic, bullet list, numbered list and link. Emits HTML that the
// server sanitizes again before saving (see rich-text.ts), so this never has to be trusted.

const toolButton =
  'rounded-[8px] px-2.5 py-1.5 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--emerald)]'

export default function RichTextEditor({
  value,
  onChange,
  label,
  labelledBy,
  placeholder = 'Add more detail (optional)',
  disabled = false,
}: {
  value: string
  onChange: (html: string) => void
  /** Accessible name when no visible label is linked with labelledBy. */
  label?: string
  labelledBy?: string
  placeholder?: string
  disabled?: boolean
}) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    content: sanitizeRichHtml(value),
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'] },
      }),
    ],
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label ?? 'Description',
        ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
        'data-placeholder': placeholder,
        class:
          'rich-text min-h-[8rem] px-3 py-2 text-sm leading-6 text-[var(--navy)] focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[var(--emerald-dark)] [&_a]:underline [&_h2]:text-base [&_h2]:font-bold [&_h3]:font-bold',
      },
    },
    onUpdate: ({ editor: ed }) => onChange(ed.isEmpty ? '' : ed.getHTML()),
  })

  useEffect(() => {
    editor?.setEditable(!disabled)
  }, [editor, disabled])

  // Reset the content when the parent loads a different theme (not on every keystroke).
  useEffect(() => {
    if (!editor) return
    const current = editor.isEmpty ? '' : editor.getHTML()
    if (value !== current && sanitizeRichHtml(value) !== sanitizeRichHtml(current)) {
      editor.commands.setContent(sanitizeRichHtml(value), { emitUpdate: false })
    }
  }, [editor, value])

  function setLink() {
    if (!editor) return
    const previous = (editor.getAttributes('link').href as string | undefined) ?? ''
    const entered = window.prompt('Link address (https://...)', previous)
    if (entered === null) return
    if (entered.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    const href = safeHref(/^[a-z][a-z0-9+.-]*:/i.test(entered.trim()) ? entered.trim() : `https://${entered.trim()}`)
    if (!href) {
      window.alert('Use a web address (https://) or an email link (mailto:).')
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }

  const active = (name: string) => (editor?.isActive(name) ? 'bg-[var(--bg-soft)] ring-1 ring-[var(--line)]' : '')

  return (
    <div
      className={`rounded-[10px] border border-[var(--line)] bg-white focus-within:border-[var(--emerald)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-[var(--emerald)] ${disabled ? 'opacity-60' : ''}`}
    >
      <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap gap-1 border-b border-[var(--line)] p-1">
        <button type="button" className={`${toolButton} ${active('bold')}`} aria-label="Bold" aria-pressed={editor?.isActive('bold') ?? false} disabled={disabled} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <span className="font-extrabold">B</span>
        </button>
        <button type="button" className={`${toolButton} ${active('italic')}`} aria-label="Italic" aria-pressed={editor?.isActive('italic') ?? false} disabled={disabled} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <span className="italic">I</span>
        </button>
        <button type="button" className={`${toolButton} ${active('bulletList')}`} aria-label="Bullet list" aria-pressed={editor?.isActive('bulletList') ?? false} disabled={disabled} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
          Bullets
        </button>
        <button type="button" className={`${toolButton} ${active('orderedList')}`} aria-label="Numbered list" aria-pressed={editor?.isActive('orderedList') ?? false} disabled={disabled} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
          Numbers
        </button>
        <button type="button" className={`${toolButton} ${active('link')}`} aria-label="Link" aria-pressed={editor?.isActive('link') ?? false} disabled={disabled} onClick={setLink}>
          Link
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
