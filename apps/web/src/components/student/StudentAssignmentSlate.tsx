'use client'

import React, { useState, useRef, useCallback, useEffect } from 'react'
import {
  X,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Undo2,
  Redo2,
  Trash2,
  PenLine,
  Highlighter,
  Type,
  Eraser,
} from 'lucide-react'
import BoardCanvas, { exportBoardPng } from '@/components/whiteboard/WhiteboardCanvas'
import type { ToolId } from '@/components/whiteboard/WhiteboardCanvas'
import {
  type BoardObject,
  type BoardDoc,
  createEmptyBoard,
  createHistory,
  commit,
  undo,
  redo,
  canUndo,
  canRedo,
  deserializeBoard,
  BOARD_WIDTH,
  BOARD_HEIGHT,
} from '@/lib/whiteboard'

export type StudentAssignmentSlateProps = {
  assignment: { id: string; title: string; instructions?: string; objectives?: string[] }
  templateMaterial?: { id: string; title: string; url: string; type: string }
  existingDoc?: unknown
  existingSubmission?: unknown
  onClose: () => void
  onSubmitted?: (submission: unknown) => void
}

const COLORS = [
  { value: '#0f172a', label: 'Navy' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#10b981', label: 'Emerald' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#ef4444', label: 'Red' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#ffffff', label: 'White' },
]

const STROKE_WIDTHS: Array<{ value: number; label: string }> = [
  { value: 2, label: 'Fine' },
  { value: 4, label: 'Med' },
  { value: 8, label: 'Thick' },
  { value: 16, label: 'Marker' },
]

function buildDoc(objects: BoardObject[], backgroundUrl?: string): BoardDoc {
  return {
    ...createEmptyBoard('blank', undefined, undefined, backgroundUrl),
    objects,
    backgroundUrl,
  }
}

export default function StudentAssignmentSlate({
  assignment,
  templateMaterial,
  existingDoc,
  onClose,
  onSubmitted,
}: StudentAssignmentSlateProps) {
  const initialObjects: BoardObject[] = (() => {
    if (existingDoc) {
      try {
        return deserializeBoard(existingDoc).objects
      } catch {
        return []
      }
    }
    return []
  })()

  const [objects, setObjects] = useState<BoardObject[]>(initialObjects)
  const [history, setHistory] = useState(() => createHistory(initialObjects))
  const [tool, setTool] = useState<ToolId>('pen')
  const [color, setColor] = useState('#0f172a')
  const [strokeWidth, setStrokeWidth] = useState(4)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved')
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const backgroundUrl = templateMaterial?.url

  const triggerAutoSave = useCallback(
    (doc: BoardDoc) => {
      setSaveStatus('unsaved')
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(async () => {
        setSaveStatus('saving')
        try {
          await fetch(`/api/assignments/${assignment.id}/submissions/draft`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ boardDoc: doc }),
          })
          setSaveStatus('saved')
        } catch {
          setSaveStatus('unsaved')
        }
      }, 1200)
    },
    [assignment.id],
  )

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  const handleChange = useCallback(
    (next: BoardObject[]) => {
      setHistory((h) => commit(h, next))
      setObjects(next)
      triggerAutoSave(buildDoc(next, backgroundUrl))
    },
    [triggerAutoSave, backgroundUrl],
  )

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      const next = undo(h)
      setObjects(next.present)
      triggerAutoSave(buildDoc(next.present, backgroundUrl))
      return next
    })
  }, [triggerAutoSave, backgroundUrl])

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      const next = redo(h)
      setObjects(next.present)
      triggerAutoSave(buildDoc(next.present, backgroundUrl))
      return next
    })
  }, [triggerAutoSave, backgroundUrl])

  const handleClear = useCallback(() => {
    handleChange([])
  }, [handleChange])

  const handleSubmit = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      const pngDataUrl = exportBoardPng('blank', [objects], undefined, backgroundUrl)
      const currentDoc = buildDoc(objects, backgroundUrl)
      const res = await fetch(`/api/assignments/${assignment.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_type: 'whiteboard_drawing',
          content: JSON.stringify(currentDoc),
          attachments: [
            {
              file_name: 'annotated_worksheet.png',
              url: pngDataUrl,
              mime_type: 'image/png',
            },
          ],
          boardDoc: currentDoc,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Submission failed.')
      setSubmitted(true)
      setTimeout(() => {
        onSubmitted?.(data.submission)
        onClose()
      }, 2000)
    } catch {
      setSubmitting(false)
    }
  }

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? 'Saved to cloud'
        : 'Unsaved changes'

  const saveLabelClass =
    saveStatus === 'saved'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : 'text-amber-700 bg-amber-50 border-amber-200'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <h2 className="flex-1 truncate text-sm font-bold text-slate-900">{assignment.title}</h2>

        {(assignment.instructions || (assignment.objectives?.length ?? 0) > 0) && (
          <button
            type="button"
            onClick={() => setInstructionsOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-[9px] border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {instructionsOpen ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Hide
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Instructions
              </>
            )}
          </button>
        )}

        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${saveLabelClass}`}
        >
          {saveLabel}
        </span>

        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="rounded-[9px] bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting ? 'Submitting…' : 'Turn In Assignment'}
        </button>
      </header>

      {/* Instructions panel */}
      {instructionsOpen && (
        <div className="shrink-0 border-b border-blue-100 bg-blue-50 px-4 py-3 text-xs text-slate-700">
          {assignment.instructions && <p className="leading-relaxed">{assignment.instructions}</p>}
          {(assignment.objectives?.length ?? 0) > 0 && (
            <ul className="mt-2 list-disc pl-4 space-y-0.5">
              {assignment.objectives!.map((obj, i) => (
                <li key={i}>{obj}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Canvas area */}
      <div className="flex flex-1 flex-col overflow-hidden bg-slate-100">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          {/* Drawing tools */}
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'pen' as ToolId, Icon: PenLine, label: 'Pen' },
                { id: 'highlighter' as ToolId, Icon: Highlighter, label: 'Highlighter' },
                { id: 'text' as ToolId, Icon: Type, label: 'Text' },
                { id: 'eraser' as ToolId, Icon: Eraser, label: 'Eraser' },
              ] as const
            ).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1.5 text-[11px] font-semibold ${
                  tool === id
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Color palette */}
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                title={c.label}
                className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                  color === c.value ? 'border-slate-700 scale-110' : 'border-slate-300'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Stroke widths */}
          <div className="flex items-center gap-1">
            {STROKE_WIDTHS.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setStrokeWidth(s.value)}
                className={`rounded-[7px] px-2 py-1 text-[10px] font-semibold ${
                  strokeWidth === s.value
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* History controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo(history)}
              title="Undo"
              className="rounded-[9px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo(history)}
              title="Redo"
              className="rounded-[9px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              title="Clear board"
              className="inline-flex items-center gap-1 rounded-[9px] border border-rose-200 px-2 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div className="flex flex-1 items-start justify-center overflow-auto p-4">
          <BoardCanvas
            objects={objects}
            template="blank"
            backgroundUrl={backgroundUrl}
            tool={tool}
            color={color}
            width={strokeWidth}
            zoom={1}
            onChange={handleChange}
            className="max-h-full h-full shadow-lg border-slate-300"
          />
        </div>
      </div>

      {/* Celebration overlay */}
      {submitted && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-emerald-900/80">
          <div className="rounded-2xl bg-white p-8 text-center shadow-2xl">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
            <p className="mt-4 text-xl font-bold text-slate-900">Great job! 🎉</p>
            <p className="mt-1 text-sm text-slate-600">Your assignment has been submitted.</p>
          </div>
        </div>
      )}
    </div>
  )
}
