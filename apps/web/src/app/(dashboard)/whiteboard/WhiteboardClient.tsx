'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronDown, ChevronUp, Columns2, Copy, Download, ExternalLink, FileText, Focus, Folder, Image as ImageIcon, LayoutGrid, Link2, MessageSquarePlus, Minimize2, Paperclip, Pencil, PenTool, Plus, Presentation, Radio, Save, Search, Send, Trash2, Upload, User, Users, Video, X } from 'lucide-react'
import BoardCanvas, { MiniBoard, exportBoardPng, processImageFile, uid, type ToolId } from '@/components/whiteboard/WhiteboardCanvas'
import SharedBoardPanel from '@/components/whiteboard/SharedBoardPanel'
import WhiteboardToolbar from '@/components/whiteboard/WhiteboardToolbar'
import {
  WhiteboardAddPageModal,
  WhiteboardFilmstrip,
  WhiteboardPageNavigation,
  buildSelectivePushPayload,
  deleteDeckPage,
  duplicateDeckPage,
  insertDeckPages,
  moveDeckPage,
  type DeckViewMode,
  type PagePlacement,
  type PushPageSelection,
  type WhiteboardPage,
} from '@/components/whiteboard/WhiteboardPagesDeck'
import { LEVEL_LABELS } from '@/lib/gradebook-grid'
import { cn } from '@/lib/utils'
import {
  BOARD_BUTTON_NAVY,
  BOARD_COLORS,
  BOARD_TEMPLATES,
  LIVE_POLL_MS,
  PARTICIPANT_COLORS,
  STATUS_LABEL,
  STICKY_NOTE_COLORS,
  THEME_STARTERS,
  applyThemeStarter,
  buildEvidencePayload,
  buildSessionMaterialsPayload,
  buildSnapshotExport,
  canRedo,
  canUndo,
  clearUnlocked,
  commit,
  createEmptyBoard,
  createHistory,
  deriveStudentStatus,
  deserializeBoard,
  redo,
  serializeBoard,
  sessionHeading,
  studentInitials,
  themePromptText,
  undo,
  type BoardDoc,
  type BoardKind,
  type BoardObject,
  type BoardPageDoc,
  type BoardTemplate,
  type History,
  type SavedBoardFile,
  type SavedStudentFile,
  type StudentStatus,
} from '@/lib/whiteboard'
import { SHARED_UNAVAILABLE_MESSAGE, firstNameOf } from '@/lib/whiteboard-shared'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FolderTabs } from '@/components/ui/FolderTabs'
import { Button } from '@/components/ui/button'

export type WhiteboardClass = { id: string; name: string; students: { id: string; name: string }[] }
export type WhiteboardSession = { id: string; class_id: string; title: string; starts_at: string }
type Props = {
  mode: 'teacher' | 'student'
  classes: WhiteboardClass[]
  sessions: WhiteboardSession[]
  initialClassId: string
  initialSessionId: string
  self?: { id: string; name: string }
  /** Parent view: the children (first names only) this parent may draw as in this class/session. */
  drawAs?: { id: string; name: string }[]
  gradebookEnabled?: boolean
}

type View = 'board' | 'grid' | 'split' | 'shared'
type StudentBoard = { doc: BoardDoc; ready: boolean; updatedAt: string | null; status: StudentStatus }
type Skill = { id: string; name: string; subject?: string }

const field = 'h-9 rounded-lg border border-[var(--line)] bg-white px-2 text-sm text-[var(--navy)]'
const primary = `${BOARD_BUTTON_NAVY} inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-bold disabled:opacity-50`
const secondary = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] disabled:opacity-50'
const studentTabs = [
  { id: 'mine', label: 'My Private Slate', shortLabel: 'My Slate' },
  { id: 'teacher', label: 'Teacher Board', shortLabel: 'Teacher Board' },
  { id: 'shared', label: 'Shared Class Canvas', shortLabel: 'Shared Canvas' },
] as const

const dateLabel = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// ---- Outer shell: class + session selection -------------------------------------------------------

export default function WhiteboardClient(props: Props) {
  const { classes, sessions, mode } = props
  const isStudent = mode === 'student'
  const scopeField = cn(field, isStudent && 'max-sm:h-8 max-sm:max-w-full max-sm:truncate max-sm:py-1 max-sm:text-xs')
  const [classId, setClassId] = useState(props.initialClassId)
  const [sessionId, setSessionId] = useState(props.initialSessionId)
  const klass = classes.find((c) => c.id === classId) ?? classes[0]
  const classSessions = sessions.filter((s) => s.class_id === klass?.id)
  const session = classSessions.find((s) => s.id === sessionId) ?? null

  useEffect(() => {
    const q = new URLSearchParams()
    if (session) q.set('session', session.id)
    if (klass) q.set('class', klass.id)
    window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`)
  }, [session, klass])

  // Parent view: who is drawing. Remembered per device, per class/session; every save is still verified by the server.
  const drawAs = props.drawAs
  const choiceKey = `doodlepad.whiteboard.child:${klass?.id ?? ''}:${session?.id ?? ''}`
  const [childId, setChildId] = useState<string | null>(null)
  const [choiceReady, setChoiceReady] = useState(!drawAs)
  useEffect(() => {
    if (!drawAs) return
    let saved: string | null = null
    try {
      saved = window.localStorage.getItem(choiceKey)
    } catch {
      saved = null
    }
    // localStorage is only readable after hydration, so the remembered child is applied in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChildId(drawAs.find((c) => c.id === saved)?.id ?? (drawAs.length === 1 ? drawAs[0].id : null))
    setChoiceReady(true)
  }, [drawAs, choiceKey])
  const chooseChild = (id: string | null) => {
    setChildId(id)
    if (!id) return
    try {
      window.localStorage.setItem(choiceKey, id)
    } catch {
      // Private mode: the choice just is not remembered.
    }
  }
  const child = drawAs?.find((c) => c.id === childId) ?? null

  const [themeQuestion, setThemeQuestion] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    return new URLSearchParams(window.location.search).get('themeQuestion')
  })

  if (!klass)
    return (
      <div className="rounded-xl border border-[var(--line)] bg-white p-6">
        <h1 className="text-xl font-bold text-[var(--navy)]">Whiteboard</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">
          {mode === 'student' ? 'Your teacher has not added you to a class yet.' : 'Create a class with students to start teaching on the whiteboard.'}
        </p>
      </div>
    )

  return (
    <div className={cn('space-y-4', isStudent && 'max-sm:space-y-2')}>
      {isStudent && (
        <header className="flex flex-wrap items-end justify-between gap-3 max-sm:gap-1.5">
          <div className="max-sm:min-w-0 max-sm:max-w-full">
            <h1
              className="text-base sm:text-2xl font-bold text-[var(--navy)] truncate"
              data-testid="whiteboard-heading"
            >
              {session ? sessionHeading(session, klass.name) : `Class board - ${klass.name}`}
            </h1>
          </div>
          <div className={drawAs ? 'hidden' : 'flex flex-wrap gap-2 max-sm:max-w-full max-sm:flex-nowrap'}>
            {classes.length > 1 && (
              <label className="text-xs font-semibold text-slate-600 max-sm:min-w-0">
                <span className="sr-only">Class</span>
                <select
                  className={scopeField}
                  value={klass.id}
                  onChange={(e) => {
                    setClassId(e.target.value)
                    setSessionId('')
                  }}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-xs font-semibold text-slate-600 max-sm:min-w-0">
              <span className="sr-only">Session</span>
              <select className={scopeField} value={session?.id ?? ''} onChange={(e) => setSessionId(e.target.value)}>
                <option value="">No session (class board)</option>
                {classSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {dateLabel(s.starts_at)} - {s.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
      )}
      {drawAs && child && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3" data-testid="drawing-as-banner">
          <p className="text-base font-bold text-[var(--navy)]">Drawing as {child.name}</p>
          {drawAs.length > 1 && (
            <button type="button" className={secondary} onClick={() => setChildId(null)}>
              Switch
            </button>
          )}
        </div>
      )}
      {drawAs && !child ? (
        choiceReady && (
          <div className="rounded-xl border border-[var(--line)] bg-white p-6" data-testid="who-is-drawing">
            <h2 className="text-lg font-bold text-[var(--navy)]">Who&apos;s drawing?</h2>
            <p className="mt-1 text-sm text-[var(--slate)]">Pick a child. You can switch any time.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              {drawAs.map((c) => (
                <button key={c.id} type="button" className={primary} onClick={() => chooseChild(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
      <Studio
        key={`${klass.id}:${session?.id ?? ''}:${child?.id ?? ''}`}
        {...props}
        self={child ?? props.self}
        klass={klass}
        session={session}
        classSessions={classSessions}
        onSelectClass={(id: string) => {
          setClassId(id)
          setSessionId('')
        }}
        onSelectSession={(id: string) => setSessionId(id)}
        themeQuestion={themeQuestion}
        onClearThemeQuestion={() => setThemeQuestion(null)}
      />
      )}
    </div>
  )
}

// ---- Studio: one board scope (class + optional session) ----------------------------------------------

function Studio({
  mode,
  classes = [],
  klass,
  session,
  classSessions = [],
  onSelectClass,
  onSelectSession,
  self,
  gradebookEnabled,
  themeQuestion,
  onClearThemeQuestion,
}: Props & {
  klass: WhiteboardClass
  session: WhiteboardSession | null
  classSessions?: WhiteboardSession[]
  onSelectClass?: (id: string) => void
  onSelectSession?: (id: string) => void
  themeQuestion?: string | null
  onClearThemeQuestion?: () => void
}) {
  const isTeacher = mode === 'teacher'
  const sessionId = session?.id ?? null
  const scopeQs = `class=${klass.id}${session ? `&session=${session.id}` : ''}`

  // Editor state
  const [tool, setTool] = useState<ToolId>('pen')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [color, setColor] = useState<string>(BOARD_COLORS[0].value)
  const [width, setWidth] = useState(4)
  const [zoom, setZoom] = useState(1.25)
  const [template, setTemplate] = useState<BoardTemplate>('blank')
  const [templatePrompts, setTemplatePrompts] = useState<string[]>(['I notice', 'I wonder', 'Because'])
  const [showPromptModal, setShowPromptModal] = useState(false)
  const [boardToDelete, setBoardToDelete] = useState<{ id: string; title: string } | null>(null)
  const [showThemeModal, setShowThemeModal] = useState(false)
  const [hist, setHist] = useState<History>(() => createHistory())
  const [view, setView] = useState<View>('board')
  const [lastIndividualView, setLastIndividualView] = useState<'board' | 'grid' | 'split'>('board')
  const [gridSize, setGridSize] = useState<2 | 3>(3)
  const [splitStudentId, setSplitStudentId] = useState(klass.students[0]?.id ?? '')

  // Shared (server) state
  const [studentBoards, setStudentBoards] = useState<Record<string, StudentBoard>>({})
  const [feedback, setFeedback] = useState<Record<string, BoardObject[]>>({})
  const [teacherDoc, setTeacherDoc] = useState<BoardDoc | null>(null) // student mode: what the teacher is showing
  const [unavailable, setUnavailable] = useState(false)
  const [disabledReason, setDisabledReason] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<'local' | 'saving' | 'saved'>('local')
  const [exportOpen, setExportOpen] = useState(false)
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState(false)
  const settingsOpen = !isDrawerCollapsed
  const setSettingsOpen = useCallback((valOrFn: boolean | ((prev: boolean) => boolean)) => {
    setIsDrawerCollapsed((prev) => {
      const nextOpen = typeof valOrFn === 'function' ? valOrFn(!prev) : valOrFn
      return !nextOpen
    })
  }, [])

  // View ▾ dropdown state & ref
  const [viewDropdownOpen, setViewDropdownOpen] = useState(false)
  const viewDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!viewDropdownOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (viewDropdownRef.current && !viewDropdownRef.current.contains(e.target as Node)) {
        setViewDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [viewDropdownOpen])

  // Export ▾ dropdown ref & click-outside / Escape listener
  const exportDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!exportOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setExportOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [exportOpen])

  // Background image state & ref
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null)
  const backgroundUrlRef = useRef<string | null>(null)
  const bgFileInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { backgroundUrlRef.current = backgroundUrl }, [backgroundUrl])

  // Multi-page deck state
  const [deckPages, setDeckPages] = useState<WhiteboardPage[]>([
    { id: 'page-1', title: 'Page 1', objects: [], backgroundUrl: null, width: 1600, height: 900 },
  ])
  const deckPagesRef = useRef<WhiteboardPage[]>(deckPages)
  useEffect(() => {
    deckPagesRef.current = deckPages
  }, [deckPages])

  const [activePageIndex, setActivePageIndex] = useState(0)
  const activePageIndexRef = useRef(0)
  useEffect(() => {
    activePageIndexRef.current = activePageIndex
  }, [activePageIndex])

  const [deckViewMode, setDeckViewMode] = useState<DeckViewMode>('single')
  const [filmstripOpen, setFilmstripOpen] = useState(false)
  const [addPageModalOpen, setAddPageModalOpen] = useState(false)
  const [addPageModalInitialTab, setAddPageModalInitialTab] = useState<'blank' | 'upload'>('blank')
  const [pushSelection, setPushSelection] = useState<PushPageSelection>('all')

  // Upload dropdown state & ref (Background Image vs Document / Files)
  const [uploadDropdownOpen, setUploadDropdownOpen] = useState(false)
  const uploadDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!uploadDropdownOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (uploadDropdownRef.current && !uploadDropdownRef.current.contains(e.target as Node)) {
        setUploadDropdownOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUploadDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [uploadDropdownOpen])

  const handleBackgroundChange = useCallback((url: string | null) => {
    setBackgroundUrl(url)
    backgroundUrlRef.current = url
    setDeckPages((prev) =>
      prev.map((p, idx) =>
        idx === activePageIndexRef.current ? { ...p, backgroundUrl: url } : p
      )
    )
    dirty.current = true
  }, [])

  const handleSwitchPage = useCallback((targetIndex: number) => {
    setDeckPages((prev) => {
      const clamped = Math.max(0, Math.min(prev.length - 1, targetIndex))
      if (clamped === activePageIndexRef.current) return prev
      const currentSaved = prev.map((p, idx) =>
        idx === activePageIndexRef.current
          ? { ...p, objects: hist.present, backgroundUrl }
          : p
      )
      const targetPage = currentSaved[clamped]
      setActivePageIndex(clamped)
      activePageIndexRef.current = clamped
      setHist(createHistory(targetPage.objects || []))
      setBackgroundUrl(targetPage.backgroundUrl ?? null)
      backgroundUrlRef.current = targetPage.backgroundUrl ?? null
      dirty.current = true
      return currentSaved
    })
  }, [hist.present, backgroundUrl])

  const handleMovePage = useCallback((index: number, direction: 'left' | 'right') => {
    const currentDeck = deckPagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, objects: hist.present, backgroundUrl } : p
    )
    const { pages: nextPages, activeIndex: nextActive } = moveDeckPage(currentDeck, index, direction, activePageIndexRef.current)
    setDeckPages(nextPages)
    deckPagesRef.current = nextPages
    if (nextActive !== activePageIndexRef.current) {
      setActivePageIndex(nextActive)
      activePageIndexRef.current = nextActive
      const target = nextPages[nextActive]
      setHist(createHistory(target.objects || []))
      setBackgroundUrl(target.backgroundUrl ?? null)
      backgroundUrlRef.current = target.backgroundUrl ?? null
    }
    dirty.current = true
  }, [hist.present, backgroundUrl])

  const handleDuplicatePage = useCallback((index: number) => {
    const currentDeck = deckPagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, objects: hist.present, backgroundUrl } : p
    )
    const { pages: nextPages, activeIndex: nextActive } = duplicateDeckPage(currentDeck, index)
    setDeckPages(nextPages)
    deckPagesRef.current = nextPages
    setActivePageIndex(nextActive)
    activePageIndexRef.current = nextActive
    const target = nextPages[nextActive]
    setHist(createHistory(target.objects || []))
    setBackgroundUrl(target.backgroundUrl ?? null)
    backgroundUrlRef.current = target.backgroundUrl ?? null
    dirty.current = true
  }, [hist.present, backgroundUrl])

  const handleDeletePage = useCallback((index: number) => {
    const currentDeck = deckPagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, objects: hist.present, backgroundUrl } : p
    )
    const { pages: nextPages, activeIndex: nextActive } = deleteDeckPage(currentDeck, index, activePageIndexRef.current)
    setDeckPages(nextPages)
    deckPagesRef.current = nextPages
    setActivePageIndex(nextActive)
    activePageIndexRef.current = nextActive
    const target = nextPages[nextActive]
    setHist(createHistory(target.objects || []))
    setBackgroundUrl(target.backgroundUrl ?? null)
    backgroundUrlRef.current = target.backgroundUrl ?? null
    dirty.current = true
  }, [hist.present, backgroundUrl])

  const handleAddPages = useCallback((newPages: WhiteboardPage[], placement: PagePlacement) => {
    const currentDeck = deckPagesRef.current.map((p, idx) =>
      idx === activePageIndexRef.current ? { ...p, objects: hist.present, backgroundUrl } : p
    )
    const { pages: nextPages, activeIndex: nextActive } = insertDeckPages(currentDeck, newPages, placement, activePageIndexRef.current)
    setDeckPages(nextPages)
    deckPagesRef.current = nextPages
    setActivePageIndex(nextActive)
    activePageIndexRef.current = nextActive
    const targetPage = nextPages[nextActive]
    setHist(createHistory(targetPage.objects || []))
    setBackgroundUrl(targetPage.backgroundUrl ?? null)
    backgroundUrlRef.current = targetPage.backgroundUrl ?? null
    dirty.current = true
    setAddPageModalOpen(false)
  }, [hist.present, backgroundUrl])

  const handleBackgroundUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const img = new Image()
    img.onload = () => {
      const MAX_W = 1600
      const MAX_H = 900
      let w = img.naturalWidth
      let h = img.naturalHeight
      if (w > MAX_W || h > MAX_H) {
        const scale = Math.min(MAX_W / w, MAX_H / h)
        w = Math.round(w * scale)
        h = Math.round(h * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0, w, h)
      handleBackgroundChange(canvas.toDataURL('image/jpeg', 0.85))
      URL.revokeObjectURL(img.src)
    }
    img.src = URL.createObjectURL(file)
    e.target.value = ''
  }, [handleBackgroundChange])
  const [studentControlsOpen, setStudentControlsOpen] = useState(true)
  const [studentTab, setStudentTab] = useState<'mine' | 'teacher' | 'shared'>('mine')
  // Collaborative board: on/off comes from the shared board; unavailable until the database is updated.
  const [sharedCollab, setSharedCollab] = useState(false)
  const [sharedUnavailable, setSharedUnavailable] = useState(false)
  const onSharedUnavailable = useCallback(() => {
    setSharedUnavailable(true)
    setView((v) => (v === 'shared' ? 'board' : v))
    setStudentTab((t) => (t === 'shared' ? 'mine' : t))
  }, [])
  const prevBroadcastingRef = useRef(false)
  // Auto-focus on broadcasting start; auto-revert when broadcasting stops
  useEffect(() => {
    if (isTeacher) return
    const isNowBroadcasting = teacherDoc?.broadcasting === true
    if (isNowBroadcasting && !prevBroadcastingRef.current) {
      setStudentTab('teacher')
    } else if (!isNowBroadcasting && prevBroadcastingRef.current) {
      setStudentTab((t) => (t === 'teacher' ? 'mine' : t))
    }
    prevBroadcastingRef.current = isNowBroadcasting
  }, [teacherDoc?.broadcasting, isTeacher])
  const [ready, setReady] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)

  // Push to student slates
  const [pushModalOpen, setPushModalOpen] = useState(false)
  const [pushMode, setPushMode] = useState<'merge' | 'overwrite'>('merge')
  const [selectedPushStudentIds, setSelectedPushStudentIds] = useState<Set<string>>(() => new Set(klass.students.map((s) => s.id)))
  const [pushBusy, setPushBusy] = useState(false)
  const lastAdoptedPushedAt = useRef<string | null>(null)
  const [pushedNotification, setPushedNotification] = useState<string | null>(null)

  useEffect(() => {
    if (pushModalOpen) {
      setSelectedPushStudentIds(new Set(klass.students.map((s) => s.id)))
    }
  }, [pushModalOpen, klass.students])

  // Board title + inline editing
  const defaultBoardTitle = session ? sessionHeading(session, klass.name) : `Class board - ${klass.name}`
  const [boardTitle, setBoardTitle] = useState(defaultBoardTitle)
  const [isTitleEditing, setIsTitleEditing] = useState(false)
  const [titleDraft, setTitleDraft] = useState(defaultBoardTitle)
  const boardTitleRef = useRef(defaultBoardTitle)
  useEffect(() => { boardTitleRef.current = boardTitle }, [boardTitle])

  // Studio tab: 'canvas' | 'boards' (teacher only)
  const [activeTab, setActiveTab] = useState<'canvas' | 'boards'>('canvas')

  // My Boards gallery (localStorage per class)
  type MyBoard = {
    id: string
    classId: string
    sessionId: string | null
    sessionTitle?: string
    title: string
    template: BoardTemplate
    templatePrompts?: string[]
    backgroundUrl?: string | null
    objects: BoardObject[]
    pages?: BoardPageDoc[]
    createdAt: string
    updatedAt: string
    authorId?: string
    authorName?: string
  }
  const myBoardsKey = `doodlepad_my_boards_${klass.id}`
  const [myBoards, setMyBoards] = useState<MyBoard[]>(() => {
    if (typeof window === 'undefined') return []
    try {
      const raw = window.localStorage.getItem(myBoardsKey)
      return raw ? (JSON.parse(raw) as MyBoard[]) : []
    } catch {
      return []
    }
  })
  const saveMyBoards = useCallback((boards: MyBoard[], syncBoard?: MyBoard) => {
    setMyBoards(boards)
    try { window.localStorage.setItem(myBoardsKey, JSON.stringify(boards)) } catch { /* private mode */ }
    if (syncBoard && klass?.id) {
      fetch('/api/whiteboard/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classId: klass.id, board: syncBoard }),
      }).catch(() => {})
    }
  }, [myBoardsKey, klass?.id])

  const deleteCloudBoard = useCallback((boardId: string) => {
    if (klass?.id) {
      fetch(`/api/whiteboard/saved?class_id=${klass.id}&id=${boardId}`, { method: 'DELETE' }).catch(() => {})
    }
  }, [klass?.id])

  // Cloud sync: merge remote boards on mount or class change
  const cloudSyncDone = useRef<string | null>(null)
  useEffect(() => {
    if (!isTeacher || !klass?.id || cloudSyncDone.current === klass.id) return
    cloudSyncDone.current = klass.id
    fetch(`/api/whiteboard/saved?class_id=${klass.id}`)
      .then((r) => r.json())
      .then((data: { boards?: MyBoard[]; unavailable?: boolean }) => {
        if (!data.boards?.length) return
        setMyBoards((prev) => {
          const ids = new Set(prev.map((b) => b.id))
          const merged = [...prev]
          for (const remote of data.boards!) {
            if (!remote.id || ids.has(remote.id)) continue
            merged.push(remote)
            ids.add(remote.id)
          }
          if (merged.length !== prev.length) {
            try { window.localStorage.setItem(myBoardsKey, JSON.stringify(merged)) } catch { /* private mode */ }
          }
          return merged
        })
      })
      .catch(() => {})
  }, [isTeacher, klass?.id, myBoardsKey])

  // Scope filter for Saved Boards: "mine" vs "team"
  const [scopeFilter, setScopeFilter] = useState<'mine' | 'team'>('mine')

  // Filter states for My Boards
  const [sessionFilter, setSessionFilter] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [prepModalOpen, setPrepModalOpen] = useState(false)

  const upcomingSessions = useMemo(() => {
    const now = Date.now()
    return classSessions
      .filter((s) => new Date(s.starts_at).getTime() > now)
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
  }, [classSessions])

  const pastSessions = useMemo(() => {
    const now = Date.now()
    return classSessions
      .filter((s) => new Date(s.starts_at).getTime() <= now)
      .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime())
  }, [classSessions])

  const isMineBoard = useCallback((b: MyBoard) => !b.authorId || b.authorId === self?.id, [self?.id])
  const myCount = useMemo(() => myBoards.filter(isMineBoard).length, [myBoards, isMineBoard])
  const teamCount = myBoards.length

  const filteredBoards = useMemo(() => {
    return myBoards.filter((b) => {
      // Apply scope filter (mine vs team)
      if (scopeFilter === 'mine' && !isMineBoard(b)) return false

      const boardSession = classSessions.find((s) => s.id === b.sessionId)
      const isFuture = boardSession ? new Date(boardSession.starts_at).getTime() > Date.now() : false
      const isPast = boardSession ? new Date(boardSession.starts_at).getTime() <= Date.now() : false

      // Apply sessionFilter
      if (sessionFilter === 'upcoming') {
        if (!isFuture) return false
      } else if (sessionFilter === 'past') {
        if (!isPast) return false
      } else if (sessionFilter === 'none') {
        if (b.sessionId) return false
      } else if (sessionFilter !== 'all') {
        if (b.sessionId !== sessionFilter) return false
      }

      // Apply dateFilter
      if (dateFilter === 'today') {
        if (new Date(b.updatedAt).toDateString() !== new Date().toDateString()) return false
      } else if (dateFilter === 'week') {
        if (Date.now() - new Date(b.updatedAt).getTime() > 7 * 86_400_000) return false
      } else if (dateFilter === 'month') {
        if (Date.now() - new Date(b.updatedAt).getTime() > 30 * 86_400_000) return false
      }

      // Apply searchQuery
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const titleMatch = b.title.toLowerCase().includes(q)
        const sessionMatch = boardSession ? boardSession.title.toLowerCase().includes(q) : false
        if (!titleMatch && !sessionMatch) return false
      }

      return true
    })
  }, [myBoards, classSessions, sessionFilter, dateFilter, searchQuery, scopeFilter, isMineBoard])

  const isFilterActive = sessionFilter !== 'all' || dateFilter !== 'all' || searchQuery.trim() !== ''

  // Online session state
  type MeetingState = { active: boolean; meet_url: string | null } | null
  const [meeting, setMeeting] = useState<MeetingState>(null)
  const [meetingLoading, setMeetingLoading] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  // Meeting modal state
  const [meetingModalOpen, setMeetingModalOpen] = useState(false)
  const [meetingModalSessionId, setMeetingModalSessionId] = useState<string | null>(null)
  const [meetingProvider, setMeetingProvider] = useState<'google_meet' | 'custom'>('google_meet')
  const [customUrlInput, setCustomUrlInput] = useState('')
  const [urlError, setUrlError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/integrations/google/status')
      .then((r) => r.json())
      .then((data: { connected?: boolean }) => {
        if (data?.connected) setGoogleConnected(true)
      })
      .catch(() => {})
  }, [])

  // Fullscreen state & container ref
  const canvasWrapperRef = useRef<HTMLDivElement>(null)
  const [isFullscreen, setIsFullscreen] = useState(() => {
    if (typeof window === 'undefined') return false
    const params = new URLSearchParams(window.location.search)
    return params.get('fullscreen') === 'true' || params.get('mode') === 'standalone'
  })
  const [isCssFullscreen, setIsCssFullscreen] = useState(() => {
    if (typeof window === 'undefined') return false
    const params = new URLSearchParams(window.location.search)
    return params.get('fullscreen') === 'true' || params.get('mode') === 'standalone'
  })

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        try {
          await document.exitFullscreen()
        } catch {
          // Ignore exit error
        }
      }
      setIsFullscreen(false)
      setIsCssFullscreen(false)
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href)
        if (url.searchParams.has('fullscreen')) {
          url.searchParams.delete('fullscreen')
          window.history.replaceState(null, '', `${url.pathname}${url.search ? url.search : ''}`)
        }
      }
    } else {
      const el = canvasWrapperRef.current
      if (el && typeof el.requestFullscreen === 'function') {
        try {
          await el.requestFullscreen()
          setIsFullscreen(true)
          setIsCssFullscreen(false)
        } catch {
          // Fallback to CSS fullscreen when requestFullscreen is rejected or blocked
          setIsFullscreen(true)
          setIsCssFullscreen(true)
        }
      } else {
        setIsFullscreen(true)
        setIsCssFullscreen(true)
      }
    }
  }, [isFullscreen])

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isDocFullscreen = Boolean(typeof document !== 'undefined' && document.fullscreenElement)
      if (isDocFullscreen) {
        setIsFullscreen(true)
      } else {
        setIsFullscreen(false)
        setIsCssFullscreen(false)
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href)
          if (url.searchParams.has('fullscreen')) {
            url.searchParams.delete('fullscreen')
            window.history.replaceState(null, '', `${url.pathname}${url.search ? url.search : ''}`)
          }
        }
      }
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  useEffect(() => {
    if (!isCssFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false)
        setIsCssFullscreen(false)
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href)
          if (url.searchParams.has('fullscreen')) {
            url.searchParams.delete('fullscreen')
            window.history.replaceState(null, '', `${url.pathname}${url.search ? url.search : ''}`)
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isCssFullscreen])

  const handleOpenNewWindow = useCallback(() => {
    if (typeof window === 'undefined') return
    const currentUrl = new URL(window.location.href)
    if (klass?.id) currentUrl.searchParams.set('class', klass.id)
    if (session?.id) currentUrl.searchParams.set('session', session.id)
    currentUrl.searchParams.set('fullscreen', 'true')
    window.open(currentUrl.toString(), '_blank', 'noopener,noreferrer')
  }, [klass?.id, session?.id])

  const dirty = useRef(false) // local edits not yet loaded from / saved to the server
  const loaded = useRef(false)
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const feedbackTouched = useRef(new Set<string>())

  useEffect(() => {
    loaded.current = false
  }, [klass.id, sessionId])

  const apply = useCallback(
    (op: (h: History) => History) => {
      dirty.current = true
      setHist(op)
    },
    [],
  )
  const onChange = useCallback((next: BoardObject[]) => apply((h) => commit(h, next)), [apply])

  // Inject a Weekly Theme starter sticky when themeQuestion is provided via URL param
  useEffect(() => {
    if (!themeQuestion || !isTeacher) return
    const starterText = themePromptText(themeQuestion)
    const starterObj: BoardObject = {
      id: uid(),
      type: 'text',
      variant: 'sticky',
      color: '#fbbf24',
      x: 120,
      y: 80,
      text: starterText,
      size: 20,
    }
    setHist((h) => commit(h, [...h.present, starterObj]))
    onClearThemeQuestion?.()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeQuestion])

  // ---- persistence ------------------------------------------------------------------------------

  const putBoard = useCallback(
    async (
      kind: BoardKind,
      studentId: string | null,
      objects: BoardObject[],
      tpl: BoardTemplate,
      isReady = false,
      isBroadcasting?: boolean,
      prompts?: string[],
      bgUrl?: string | null,
    ) => {
      setSaveState('saving')
      try {
        const effectiveBg = bgUrl !== undefined ? bgUrl : backgroundUrlRef.current
        const currentDeck = deckPagesRef.current.map((p, idx) =>
          idx === activePageIndexRef.current ? { ...p, objects, backgroundUrl: effectiveBg ?? null } : p
        )
        const doc: BoardDoc = {
          ...createEmptyBoard(tpl, prompts ?? templatePrompts, boardTitleRef.current, effectiveBg ?? undefined),
          objects,
          ...(currentDeck.length > 0
            ? {
                pages: currentDeck.map((p) => ({
                  id: p.id,
                  title: p.title,
                  backgroundUrl: p.backgroundUrl ?? null,
                  objects: p.objects,
                  width: p.width,
                  height: p.height,
                })),
              }
            : {}),
          ...(isBroadcasting !== undefined ? { broadcasting: isBroadcasting } : {}),
        }
        const res = await fetch('/api/whiteboard', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ classId: klass.id, sessionId, kind, studentId, doc, ready: isReady }),
        })
        if (res.status === 503) {
          setUnavailable(true)
          setSaveState('local')
          return false
        }
        if (res.status === 403) {
          const body = await res.json().catch(() => ({})) as { unavailable?: boolean; reason?: string }
          if (body.unavailable) {
            setUnavailable(true)
            if (body.reason) setDisabledReason(body.reason)
          }
          setSaveState('local')
          return false
        }
        if (!res.ok) throw new Error('save failed')
        setSaveState('saved')
        return true
      } catch {
        setSaveState('local')
        return false
      }
    },
    [klass.id, sessionId, templatePrompts],
  )

  // Debounced autosave of the board this person owns (teacher board, or the student's own board).
  useEffect(() => {
    if (!dirty.current || !loaded.current || unavailable) {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current)
        autosaveTimer.current = undefined
      }
      return
    }
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current)
    }
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = undefined
      if (!dirty.current) return
      void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), hist.present, template, ready, isTeacher ? broadcasting : undefined, templatePrompts, backgroundUrl)
      dirty.current = false
    }, 1200)
    return () => {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current)
        autosaveTimer.current = undefined
      }
    }
  }, [hist.present, template, templatePrompts, ready, broadcasting, isTeacher, self?.id, putBoard, unavailable, backgroundUrl])

  // Leaving this board (switching child, class or session) saves pending edits to the board this Studio owned,
  // using the ids captured here so they can never land on whichever board loads next.
  const latest = useRef({ objects: hist.present, template, templatePrompts, ready, broadcasting, isTeacher, selfId: self?.id ?? null, classId: klass.id, sessionId, unavailable, backgroundUrl })
  useEffect(() => {
    latest.current = { objects: hist.present, template, templatePrompts, ready, broadcasting, isTeacher, selfId: self?.id ?? null, classId: klass.id, sessionId, unavailable, backgroundUrl }
  })
  useEffect(
    () => () => {
      const l = latest.current
      if (!dirty.current || !loaded.current || l.unavailable) return
      if (!l.isTeacher && !l.selfId) return
      const doc: BoardDoc = { ...createEmptyBoard(l.template, l.templatePrompts, boardTitleRef.current, l.backgroundUrl ?? undefined), objects: l.objects, ...(l.isTeacher ? { broadcasting: l.broadcasting } : {}) }
      void fetch('/api/whiteboard', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classId: l.classId, sessionId: l.sessionId, kind: l.isTeacher ? 'teacher' : 'student', studentId: l.isTeacher ? null : l.selfId, doc, ready: l.ready }),
      }).catch(() => undefined)
    },
    [],
  )

  // Polling seam: persisted API + bounded interval, cleaned up on unmount. Replace this effect with a
  // Supabase realtime subscription later; the PUT/GET contract in /api/whiteboard stays the same.
  useEffect(() => {
    let stopped = false
    let inflight = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      if (!stopped) timer = setTimeout(tick, LIVE_POLL_MS)
    }
    async function tick() {
      if (stopped || inflight || document.hidden) return schedule()
      inflight = true
      try {
        const res = await fetch(`/api/whiteboard?${scopeQs}`, { cache: 'no-store' })
        if (!res.ok || stopped) return
        const data = (await res.json()) as { boards?: { student_id: string | null; kind: BoardKind; doc: unknown; ready: boolean; updated_at: string }[]; unavailable?: boolean; reason?: string }
        if (data.unavailable) {
          setUnavailable(true)
          if (data.reason) setDisabledReason(data.reason)
        }
        const now = Date.now()
        const nextStudents: Record<string, StudentBoard> = {}
        const nextFeedback: Record<string, BoardObject[]> = {}
        let teacher: BoardDoc | null = null
        let mine: BoardDoc | null = null
        let mineReady = false
        for (const row of data.boards ?? []) {
          const doc = deserializeBoard(row.doc)
          if (row.kind === 'teacher') teacher = doc
          else if (row.kind === 'shared') setSharedCollab(doc.collaborative === true)
          else if (row.kind === 'feedback' && row.student_id) nextFeedback[row.student_id] = doc.objects
          else if (row.kind === 'student' && row.student_id) {
            nextStudents[row.student_id] = { doc, ready: row.ready, updatedAt: row.updated_at, status: deriveStudentStatus({ updatedAt: row.updated_at, ready: row.ready, now }) }
            if (row.student_id === self?.id) {
              mine = doc
              mineReady = row.ready
            }
          }
        }
        if (isTeacher) setStudentBoards(nextStudents)
        setFeedback((prev) => {
          const merged = { ...nextFeedback }
          for (const id of feedbackTouched.current) if (prev[id]) merged[id] = prev[id]
          return merged
        })
        if (!isTeacher) setTeacherDoc(teacher)
        if (!loaded.current) {
          // First load: adopt the saved board unless the person already started drawing.
          const saved = isTeacher ? teacher : mine
          if (saved && !dirty.current) {
            if (saved.pages && saved.pages.length > 0) {
              const pages: WhiteboardPage[] = saved.pages.map((p, idx) => ({
                id: p.id || `page-${idx + 1}`,
                title: p.title || `Page ${idx + 1}`,
                objects: p.objects || [],
                backgroundUrl: p.backgroundUrl ?? null,
                width: p.width || 1600,
                height: p.height || 900,
              }))
              setDeckPages(pages)
              deckPagesRef.current = pages
              setActivePageIndex(0)
              activePageIndexRef.current = 0
              setHist(createHistory(pages[0].objects))
              setBackgroundUrl(pages[0].backgroundUrl ?? null)
              backgroundUrlRef.current = pages[0].backgroundUrl ?? null
            } else {
              const singlePage: WhiteboardPage = {
                id: 'page-1',
                title: 'Page 1',
                objects: saved.objects,
                backgroundUrl: saved.backgroundUrl ?? null,
                width: 1600,
                height: 900,
              }
              setDeckPages([singlePage])
              deckPagesRef.current = [singlePage]
              setActivePageIndex(0)
              activePageIndexRef.current = 0
              setHist(createHistory(saved.objects))
              if (saved.backgroundUrl) {
                setBackgroundUrl(saved.backgroundUrl)
                backgroundUrlRef.current = saved.backgroundUrl
              }
            }
            setTemplate(saved.template)
            if (saved.templatePrompts && saved.templatePrompts.length > 0) setTemplatePrompts(saved.templatePrompts)
            if (isTeacher && saved.title) { setBoardTitle(saved.title); boardTitleRef.current = saved.title }
            if (!isTeacher) setReady(mineReady)
            if (isTeacher && saved.broadcasting) setBroadcasting(true)
          } else if (!isTeacher && teacher && !dirty.current) {
            setTemplate(teacher.template)
            if (teacher.templatePrompts && teacher.templatePrompts.length > 0) setTemplatePrompts(teacher.templatePrompts)
            if (teacher.backgroundUrl) {
              setBackgroundUrl(teacher.backgroundUrl)
              backgroundUrlRef.current = teacher.backgroundUrl
            }
          }
          loaded.current = true
        }
        if (!isTeacher && mine?.pushed_at && mine.pushed_at !== lastAdoptedPushedAt.current) {
          lastAdoptedPushedAt.current = mine.pushed_at
          const isOverwrite = mine.push_mode === 'overwrite'
          if (isOverwrite) {
            if (autosaveTimer.current) {
              clearTimeout(autosaveTimer.current)
              autosaveTimer.current = undefined
            }
            dirty.current = false
            if (mine.pages && mine.pages.length > 0) {
              const pages: WhiteboardPage[] = mine.pages.map((p, idx) => ({
                id: p.id || `page-${idx + 1}`,
                title: p.title || `Page ${idx + 1}`,
                objects: p.objects || [],
                backgroundUrl: p.backgroundUrl ?? null,
                width: p.width || 1600,
                height: p.height || 900,
              }))
              setDeckPages(pages)
              deckPagesRef.current = pages
              setActivePageIndex(0)
              activePageIndexRef.current = 0
              setHist(createHistory(pages[0].objects))
              setBackgroundUrl(pages[0].backgroundUrl ?? null)
              backgroundUrlRef.current = pages[0].backgroundUrl ?? null
            } else {
              const singlePage: WhiteboardPage = {
                id: 'page-1',
                title: 'Page 1',
                objects: mine.objects || [],
                backgroundUrl: mine.backgroundUrl ?? null,
                width: 1600,
                height: 900,
              }
              setDeckPages([singlePage])
              deckPagesRef.current = [singlePage]
              setActivePageIndex(0)
              activePageIndexRef.current = 0
              setHist(createHistory(mine.objects || []))
              if (mine.backgroundUrl) {
                setBackgroundUrl(mine.backgroundUrl)
                backgroundUrlRef.current = mine.backgroundUrl
              } else {
                setBackgroundUrl(null)
                backgroundUrlRef.current = null
              }
            }
            setTemplate(mine.template)
            if (mine.templatePrompts && mine.templatePrompts.length > 0) {
              setTemplatePrompts(mine.templatePrompts)
            } else {
              setTemplatePrompts([])
            }
            setPushedNotification('Teacher reset your slate with new activity material.')
          } else if (hist.present.length === 0 && !dirty.current) {
            setHist(createHistory(mine.objects || []))
            setTemplate(mine.template)
            if (mine.templatePrompts && mine.templatePrompts.length > 0) {
              setTemplatePrompts(mine.templatePrompts)
            } else {
              setTemplatePrompts([])
            }
            if (mine.backgroundUrl) {
              setBackgroundUrl(mine.backgroundUrl)
              backgroundUrlRef.current = mine.backgroundUrl
            } else {
              setBackgroundUrl(null)
              backgroundUrlRef.current = null
            }
            setPushedNotification('Teacher pushed updated activity material to your slate.')
          } else {
            if (autosaveTimer.current) {
              clearTimeout(autosaveTimer.current)
              autosaveTimer.current = undefined
            }
            dirty.current = false
            if (mine.template) setTemplate(mine.template)
            if (mine.templatePrompts && mine.templatePrompts.length > 0) setTemplatePrompts(mine.templatePrompts)
            if (mine.backgroundUrl) {
              setBackgroundUrl(mine.backgroundUrl)
              backgroundUrlRef.current = mine.backgroundUrl
            } else {
              setBackgroundUrl(null)
              backgroundUrlRef.current = null
            }
            const pushed = mine.objects || []
            if (pushed.length > 0) {
              const existingIds = new Set(hist.present.map((o: { id: string }) => o.id))
              const newObjects = pushed.filter((o: { id: string }) => !existingIds.has(o.id))
              if (newObjects.length > 0) {
                setHist((h) => ({ ...h, present: [...h.present, ...newObjects], future: [] }))
              }
            }
            setPushedNotification('Teacher pushed updated activity material to your slate.')
          }
        }
      } catch {
        // Network blip: keep working locally, try again next tick.
      } finally {
        inflight = false
        schedule()
      }
    }
    void tick()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [scopeQs, isTeacher, self?.id])

  // When no session is explicitly selected, resolve the closest upcoming (or first) session for this class
  const targetSession = useMemo(() => {
    if (session) return session
    if (!classSessions || classSessions.length === 0) return null
    const now = Date.now()
    const sorted = [...classSessions].sort(
      (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
    )
    const upcomingOrCurrent = sorted.find((s) => new Date(s.starts_at).getTime() >= now - 45 * 60 * 1000)
    return upcomingOrCurrent ?? sorted[0]
  }, [session, classSessions])

  const effectiveSessionId = sessionId ?? (isTeacher ? targetSession?.id ?? null : null)

  // Online session polling — students auto-refresh every 10 s; teachers load once on session change
  useEffect(() => {
    if (!effectiveSessionId) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    async function fetchMeeting() {
      try {
        const res = await fetch(`/api/sessions/${effectiveSessionId}/meeting`, { cache: 'no-store' })
        if (!res.ok || stopped) return
        const data = await res.json() as { active: boolean; meet_url: string | null }
        if (!stopped) setMeeting(data)
      } catch {
        // Network blip — keep existing state
      } finally {
        if (!stopped && !isTeacher) {
          timer = setTimeout(fetchMeeting, 10_000)
        }
      }
    }

    void fetchMeeting()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [effectiveSessionId, isTeacher])

  async function handleMeetingAction(action: 'start' | 'end', url?: string, targetId?: string) {
    const sid = targetId ?? effectiveSessionId
    if (!sid) return
    setMeetingLoading(true)
    try {
      const res = await fetch(`/api/sessions/${sid}/meeting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, meet_url: url }),
      })
      const data = await res.json() as { ok: boolean; active: boolean; meet_url?: string | null }
      if (res.ok) {
        setMeeting((prev) => ({
          active: data.active,
          meet_url: data.meet_url !== undefined ? data.meet_url : (prev?.meet_url ?? null),
        }))
        if (action === 'start' && data.meet_url) {
          window.open(data.meet_url, '_blank', 'noopener,noreferrer')
        }
        if (action === 'start' && !sessionId && sid && onSelectSession) {
          onSelectSession(sid)
        }
      }
    } catch {
      // ignore
    } finally {
      setMeetingLoading(false)
    }
  }

  function openMeetingModal(targetId?: string) {
    const sid = targetId ?? effectiveSessionId
    if (!sid) return
    setMeetingModalSessionId(sid)
    const existingUrl = meeting?.meet_url ?? ''
    if (existingUrl && !existingUrl.includes('jit.si')) {
      setCustomUrlInput(existingUrl)
      setMeetingProvider('custom')
    } else if (googleConnected) {
      setCustomUrlInput('')
      setMeetingProvider('google_meet')
    } else {
      setCustomUrlInput('')
      setMeetingProvider('custom')
    }
    setUrlError(null)
    setMeetingModalOpen(true)
  }

  function handleMeetingModalSubmit() {
    if (meetingProvider === 'custom' || !googleConnected) {
      const trimmed = customUrlInput.trim()
      if (!trimmed) {
        setUrlError('Please enter a meeting URL.')
        return
      }
      if (!/^https?:\/\//i.test(trimmed)) {
        const formatted = `https://${trimmed}`
        setCustomUrlInput(formatted)
        setMeetingModalOpen(false)
        void handleMeetingAction('start', formatted, meetingModalSessionId ?? undefined)
        return
      }
      setMeetingModalOpen(false)
      void handleMeetingAction('start', trimmed, meetingModalSessionId ?? undefined)
    } else {
      setMeetingModalOpen(false)
      void handleMeetingAction('start', undefined, meetingModalSessionId ?? undefined)
    }
  }

  // ---- new board / my boards gallery ---------------------------------------------------------------

  function handleNewBoard() {
    // When clicked from "Live Canvas": Saves current board snapshot to myBoards (if it has objects)
    if (activeTab === 'canvas' && isTeacher && loaded.current && hist.present.length > 0) {
      const existing = myBoards
      const currentPages: BoardPageDoc[] = deckPagesRef.current.map((p, idx) =>
        idx === activePageIndexRef.current
          ? { id: p.id, title: p.title, backgroundUrl: backgroundUrl ?? null, objects: hist.present, width: p.width, height: p.height }
          : { id: p.id, title: p.title, backgroundUrl: p.backgroundUrl ?? null, objects: p.objects, width: p.width, height: p.height }
      )
      const newEntry: MyBoard = {
        id: uid(),
        classId: klass.id,
        sessionId: sessionId,
        sessionTitle: session?.title,
        title: boardTitleRef.current,
        template,
        ...(templatePrompts.length > 0 ? { templatePrompts } : {}),
        backgroundUrl: backgroundUrl ?? null,
        objects: hist.present,
        pages: currentPages,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        authorId: self?.id,
        authorName: self?.name,
      }
      saveMyBoards([...existing, newEntry], newEntry)
    }
    // When clicked from "My Boards": Creates a fresh new board, sets boardTitle to "New Board - {date}", and switches activeTab to 'canvas'.
    const freshTitle = `New Board - ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
    setBoardTitle(freshTitle)
    boardTitleRef.current = freshTitle
    setTitleDraft(freshTitle)
    const initialPage: WhiteboardPage = { id: 'page-1', title: 'Page 1', objects: [], backgroundUrl: null, width: 1600, height: 900 }
    setDeckPages([initialPage])
    deckPagesRef.current = [initialPage]
    setActivePageIndex(0)
    activePageIndexRef.current = 0
    setHist(createHistory([]))
    setTemplate('blank')
    setTemplatePrompts(['I notice', 'I wonder', 'Because'])
    setBackgroundUrl(null)
    backgroundUrlRef.current = null
    dirty.current = true
    void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), [], 'blank', false, isTeacher ? broadcasting : undefined, [], null)
    setActiveTab('canvas')
  }

  function handleOpenBoard(b: MyBoard) {
    if (b.sessionId) {
      onSelectSession?.(b.sessionId)
    } else {
      onSelectSession?.('')
    }
    if (b.pages && b.pages.length > 0) {
      const pages: WhiteboardPage[] = b.pages.map((p, idx) => ({
        id: p.id || `page-${idx + 1}`,
        title: p.title || `Page ${idx + 1}`,
        objects: p.objects || [],
        backgroundUrl: p.backgroundUrl ?? null,
        width: p.width || 1600,
        height: p.height || 900,
      }))
      setDeckPages(pages)
      deckPagesRef.current = pages
      setActivePageIndex(0)
      activePageIndexRef.current = 0
      setHist(createHistory(pages[0].objects))
      if (pages[0].backgroundUrl) {
        setBackgroundUrl(pages[0].backgroundUrl)
        backgroundUrlRef.current = pages[0].backgroundUrl
      } else {
        setBackgroundUrl(null)
        backgroundUrlRef.current = null
      }
    } else {
      const singlePage: WhiteboardPage = {
        id: 'page-1',
        title: 'Page 1',
        objects: b.objects,
        backgroundUrl: b.backgroundUrl ?? null,
        width: 1600,
        height: 900,
      }
      setDeckPages([singlePage])
      deckPagesRef.current = [singlePage]
      setActivePageIndex(0)
      activePageIndexRef.current = 0
      setHist(createHistory(b.objects))
      if (b.backgroundUrl) {
        setBackgroundUrl(b.backgroundUrl)
        backgroundUrlRef.current = b.backgroundUrl
      } else {
        setBackgroundUrl(null)
        backgroundUrlRef.current = null
      }
    }
    setTemplate(b.template)
    if (b.templatePrompts && b.templatePrompts.length > 0) {
      setTemplatePrompts(b.templatePrompts)
    }
    setBoardTitle(b.title)
    boardTitleRef.current = b.title
    setTitleDraft(b.title)
    dirty.current = true
    setActiveTab('canvas')
  }

  function handlePrepForSession(targetSession: WhiteboardSession) {
    const prepTitle = `Prep: ${targetSession.title} (${dateLabel(targetSession.starts_at)})`
    const newBoard: MyBoard = {
      id: uid(),
      classId: klass.id,
      sessionId: targetSession.id,
      sessionTitle: targetSession.title,
      title: prepTitle,
      template: 'blank',
      templatePrompts: ['I notice', 'I wonder', 'Because'],
      backgroundUrl: null,
      objects: [],
      pages: [{ id: 'page-1', title: 'Page 1', objects: [], backgroundUrl: null, width: 1600, height: 900 }],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authorId: self?.id,
      authorName: self?.name,
    }
    saveMyBoards([...myBoards, newBoard], newBoard)
    onSelectSession?.(targetSession.id)
    setBoardTitle(prepTitle)
    boardTitleRef.current = prepTitle
    setTitleDraft(prepTitle)
    setHist(createHistory([]))
    setTemplate('blank')
    setTemplatePrompts(['I notice', 'I wonder', 'Because'])
    setBackgroundUrl(null)
    backgroundUrlRef.current = null
    dirty.current = true
    void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), [], 'blank', false, isTeacher ? broadcasting : undefined, [], null)
    setActiveTab('canvas')
    setPrepModalOpen(false)
  }

  // ---- teacher: feedback layer on a student's canvas ----------------------------------------------

  const [focusId, setFocusId] = useState<string | null>(null)
  const [fbHist, setFbHist] = useState<History>(() => createHistory())
  const fbTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')

  useEffect(() => () => clearTimeout(fbTimer.current), [])

  useEffect(() => {
    if (!focusId) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [focusId])

  function openFocus(id: string) {
    setFbHist(createHistory(feedback[id] ?? []))
    setFocusId(id)
  }
  function persistFeedback(id: string, objects: BoardObject[]) {
    feedbackTouched.current.add(id)
    setFeedback((f) => ({ ...f, [id]: objects }))
    clearTimeout(fbTimer.current)
    fbTimer.current = setTimeout(() => void putBoard('feedback', id, objects, studentBoards[id]?.doc.template ?? 'blank'), 500)
  }
  function changeFeedback(op: (h: History) => History) {
    if (!focusId) return
    const next = op(fbHist)
    setFbHist(next)
    persistFeedback(focusId, next.present)
  }
  function addQuickNote() {
    if (!noteFor || !noteText.trim()) return
    const existing = feedback[noteFor] ?? []
    const n = existing.filter((o) => o.type === 'text' && o.variant === 'sticky').length
    const note: BoardObject = { id: uid(), type: 'text', variant: 'sticky', color: '#0f172a', x: 60 + (n % 3) * 460, y: 40 + Math.floor(n / 3) * 200, text: noteText.trim().slice(0, 300), size: 30 }
    persistFeedback(noteFor, [...existing, note])
    setNoteFor(null)
    setNoteText('')
  }

  // ---- export, session materials, evidence --------------------------------------------------------

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [saved, setSaved] = useState<{ teacher: SavedBoardFile | null; students: SavedStudentFile[] } | null>(null)
  const title = session?.title || klass.name

  async function upload(dataUrl: string, filename: string): Promise<string> {
    const blob = await (await fetch(dataUrl)).blob()
    const form = new FormData()
    form.append('file', new File([blob], filename, { type: 'image/png' }))
    const res = await fetch('/api/learning-files', { method: 'POST', body: form })
    const body = (await res.json().catch(() => ({}))) as { resource?: { file_id?: string }; error?: string }
    if (!res.ok || !body.resource?.file_id) throw new Error(body.error || 'The image could not be uploaded. Try again.')
    return body.resource.file_id
  }

  async function saveToSession() {
    if (!session) return
    setBusy(true)
    setMessage(null)
    try {
      const board = buildSnapshotExport({ title: `${title} - board`, doc: { ...createEmptyBoard(template, templatePrompts, undefined, backgroundUrl ?? undefined), objects: hist.present }, pngDataUrl: exportBoardPng(template, [hist.present], templatePrompts, backgroundUrl ?? undefined) })
      const teacher = board.empty ? null : { file_id: await upload(board.png_data_url, board.filename), title: board.title }
      const students: SavedStudentFile[] = []
      for (const s of klass.students) {
        const sb = studentBoards[s.id]
        if (!sb || sb.doc.objects.length === 0) continue
        const snap = buildSnapshotExport({ title: `${s.name} - ${title}`, doc: sb.doc, pngDataUrl: exportBoardPng(sb.doc.template, [sb.doc.objects, feedback[s.id] ?? []], sb.doc.templatePrompts, sb.doc.backgroundUrl) })
        students.push({ student_id: s.id, file_id: await upload(snap.png_data_url, snap.filename), title: snap.title })
      }
      const payload = buildSessionMaterialsPayload({ sessionId: session.id, classId: klass.id, teacher, students })
      if (!payload.teacher && !payload.students.length) {
        setMessage({ tone: 'error', text: 'Nothing to add yet. Draw on the board or wait for student work, then save again.' })
        return
      }
      const res = await fetch('/api/whiteboard/materials', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: session.id, classId: klass.id, teacher: payload.teacher, students: payload.students }) })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not add to session materials. Try again.')
      setSaved({ teacher: payload.teacher, students: payload.students })
      setMessage({ tone: 'ok', text: `Added to session materials${payload.students.length ? ` with ${payload.students.length} student drawing${payload.students.length === 1 ? '' : 's'}` : ''}.` })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not save. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function handlePushToSlates() {
    if (selectedPushStudentIds.size === 0) return
    setPushBusy(true)
    try {
      const currentDeck = deckPagesRef.current.map((p, idx) =>
        idx === activePageIndexRef.current ? { ...p, objects: hist.present, backgroundUrl } : p
      )
      const pushPayload = buildSelectivePushPayload(currentDeck, activePageIndexRef.current, pushSelection)
      const res = await fetch('/api/whiteboard/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: klass.id,
          sessionId: session?.id ?? null,
          mode: pushMode,
          studentIds: Array.from(selectedPushStudentIds),
          doc: {
            template,
            templatePrompts,
            backgroundUrl: pushPayload.backgroundUrl,
            objects: pushPayload.objects,
            ...(pushPayload.pages.length > 0
              ? {
                  pages: pushPayload.pages.map((p) => ({
                    id: p.id,
                    title: p.title,
                    backgroundUrl: p.backgroundUrl ?? null,
                    objects: p.objects,
                    width: p.width,
                    height: p.height,
                  })),
                }
              : {}),
          },
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; pushed_count?: number }
      if (!res.ok) throw new Error(data.error || 'Failed to push board.')

      if (pushMode === 'overwrite') {
        setFeedback((prev) => {
          const next = { ...prev }
          for (const sId of selectedPushStudentIds) {
            delete next[sId]
            feedbackTouched.current.delete(sId)
          }
          return next
        })
        setStudentBoards((prev) => {
          const next = { ...prev }
          const nowStr = new Date().toISOString()
          for (const sId of selectedPushStudentIds) {
            next[sId] = {
              doc: {
                ...createEmptyBoard(template, templatePrompts, undefined, backgroundUrl ?? undefined),
                objects: [...hist.present],
                pushed_at: nowStr,
                push_mode: 'overwrite',
              },
              ready: false,
              updatedAt: nowStr,
              status: deriveStudentStatus({ updatedAt: nowStr, ready: false }),
            }
          }
          return next
        })
      } else {
        setStudentBoards((prev) => {
          const next = { ...prev }
          const nowStr = new Date().toISOString()
          for (const sId of selectedPushStudentIds) {
            const existing = next[sId]
            const existingObjects = existing?.doc?.objects ?? []
            const existingIds = new Set(existingObjects.map((o: { id: string }) => o.id))
            const newObjects = hist.present.filter((o: { id: string }) => !existingIds.has(o.id))
            next[sId] = {
              doc: {
                ...(existing?.doc ?? createEmptyBoard(template, templatePrompts, undefined, backgroundUrl ?? undefined)),
                backgroundUrl: backgroundUrl ?? undefined,
                objects: [...existingObjects, ...newObjects],
                pushed_at: nowStr,
                push_mode: 'merge',
              },
              ready: existing?.ready ?? false,
              updatedAt: nowStr,
              status: deriveStudentStatus({ updatedAt: nowStr, ready: existing?.ready ?? false }),
            }
          }
          return next
        })
      }

      setPushModalOpen(false)
      setMessage({
        tone: 'ok',
        text: `Successfully pushed board to ${data.pushed_count ?? selectedPushStudentIds.size} student slate${(data.pushed_count ?? selectedPushStudentIds.size) === 1 ? '' : 's'}.`,
      })
    } catch (err) {
      setMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Push failed. Try again.',
      })
    } finally {
      setPushBusy(false)
    }
  }

  function download(kind: 'png' | 'json') {
    const snap = buildSnapshotExport({ title, doc: { ...createEmptyBoard(template, templatePrompts, undefined, backgroundUrl ?? undefined), objects: hist.present }, pngDataUrl: exportBoardPng(template, [hist.present], templatePrompts, backgroundUrl ?? undefined) })
    const a = document.createElement('a')
    if (kind === 'png') {
      a.href = snap.png_data_url
      a.download = snap.filename
    } else {
      a.href = URL.createObjectURL(new Blob([serializeBoard({ ...createEmptyBoard(template, templatePrompts, undefined, backgroundUrl ?? undefined), objects: hist.present })], { type: 'application/json' }))
      a.download = snap.filename.replace(/\.png$/, '.json')
    }
    a.click()
    if (kind === 'json') setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  // Evidence panel
  const [evidenceOpen, setEvidenceOpen] = useState(false)
  const [skills, setSkills] = useState<Skill[] | null>(null)
  const [evStudent, setEvStudent] = useState('')
  const [evSkill, setEvSkill] = useState('')
  const [evLevel, setEvLevel] = useState(2)
  const [evNote, setEvNote] = useState('')
  const [evMessage, setEvMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  async function openEvidence() {
    setEvidenceOpen(true)
    setEvStudent((s) => s || saved?.students[0]?.student_id || '')
    if (skills) return
    try {
      const res = await fetch(`/api/gradebook?classId=${klass.id}`, { cache: 'no-store' })
      const body = (await res.json().catch(() => ({}))) as { skills?: Skill[]; error?: string }
      if (!res.ok) throw new Error(body.error || 'The gradebook is not available.')
      setSkills(body.skills ?? [])
    } catch (e) {
      setSkills([])
      setEvMessage({ tone: 'error', text: e instanceof Error ? e.message : 'The gradebook is not available.' })
    }
  }

  async function attachEvidence() {
    const file = saved?.students.find((s) => s.student_id === evStudent)
    if (!file || !evSkill) return setEvMessage({ tone: 'error', text: 'Choose a student and a skill.' })
    try {
      const payload = buildEvidencePayload({ classId: klass.id, studentId: evStudent, skillId: evSkill, level: evLevel, fileId: file.file_id, title: file.title, note: evNote })
      const res = await fetch('/api/gradebook/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'Could not attach the evidence. Try again.')
      setEvMessage({ tone: 'ok', text: 'Attached to the gradebook as evidence.' })
    } catch (e) {
      setEvMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not attach the evidence.' })
    }
  }

  // ---- derived ----------------------------------------------------------------------------------

  const layersFor = useMemo(
    () => (id: string): BoardObject[][] => [studentBoards[id]?.doc.objects ?? [], feedback[id] ?? []],
    [studentBoards, feedback],
  )
  const handleInsertMainImage = useCallback(async (file: File) => {
    try {
      const imgObj = await processImageFile(file, 300, 200)
      apply((x) => commit(x, [...x.present, imgObj]))
      setTool('select')
      setSelectedId(imgObj.id)
    } catch (e) {
      console.error('Failed to insert image:', e)
    }
  }, [apply])

  const selectedObj = useMemo(
    () => hist.present.find((o) => o.id === selectedId) ?? null,
    [hist.present, selectedId],
  )
  const isStickySelected = selectedObj?.type === 'text' && selectedObj.variant === 'sticky'
  const selectedColor = selectedObj && 'color' in selectedObj ? selectedObj.color : undefined

  useEffect(() => {
    if (selectedColor) {
      setColor(selectedColor)
    }
  }, [selectedObj?.id, selectedColor])

  const handleSetTool = useCallback((t: ToolId) => {
    setTool(t)
    if (t === 'sticky') {
      if (!STICKY_NOTE_COLORS.some((sc) => sc.value.toLowerCase() === color.toLowerCase())) {
        setColor(STICKY_NOTE_COLORS[0].value)
      }
    }
  }, [color])

  const handleSetColor = useCallback(
    (newColor: string) => {
      setColor(newColor)
      if (selectedId) {
        apply((doc) => ({
          ...doc,
          present: doc.present.map((o) => (o.id === selectedId ? { ...o, color: newColor } : o)),
        }))
      }
    },
    [selectedId, apply],
  )

  const toolbarBase = {
    tool,
    setTool: handleSetTool,
    color,
    setColor: handleSetColor,
    width,
    setWidth,
    zoom,
    setZoom,
    isStickySelected,
  }
  const mainTools = {
    ...toolbarBase,
    canUndo: canUndo(hist),
    canRedo: canRedo(hist),
    onUndo: () => apply(undo),
    onRedo: () => apply(redo),
    onClear: () => apply((x) => commit(x, clearUnlocked(x.present))),
    onInsertImage: handleInsertMainImage,
    isFullscreen,
    onToggleFullscreen: toggleFullscreen,
    onOpenNewWindow: handleOpenNewWindow,
  }
  const feedbackTools = {
    ...toolbarBase,
    canUndo: canUndo(fbHist),
    canRedo: canRedo(fbHist),
    onUndo: () => changeFeedback(undo),
    onRedo: () => changeFeedback(redo),
    onClear: () => changeFeedback((x) => commit(x, clearUnlocked(x.present))),
    onOpenNewWindow: handleOpenNewWindow,
  }
  const statusTone: Record<StudentStatus, string> = {
    active: 'bg-[var(--bg-soft)] text-slate-600',
    drawing: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
    ready: 'bg-blue-50 text-blue-700',
  }
  const focusStudent = klass.students.find((s) => s.id === focusId)
  const saveLabel = saveState === 'saving' ? 'Saving...' : saveState === 'saved' ? 'Shared' : 'On this device'

  // ---- student surface --------------------------------------------------------------------------

  if (!isTeacher) {
    const mineFeedback = self ? [feedback[self.id] ?? []] : []
    // Defense-in-depth: if studentTab is 'teacher' but broadcasting stopped, treat as 'mine'
    const effectiveStudentTab: 'mine' | 'teacher' | 'shared' =
      studentTab === 'teacher' && !teacherDoc?.broadcasting ? 'mine' : studentTab
    return (
      <div className="space-y-2 sm:space-y-3">
        {unavailable && <p className="rounded-lg bg-[var(--bg-soft)] p-3 text-xs text-slate-600">Sharing with your teacher is not switched on yet. You can still draw here.</p>}

        <div className="flex items-center justify-between sm:hidden">
          <button
            type="button"
            onClick={() => setStudentControlsOpen((o) => !o)}
            aria-expanded={studentControlsOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)] shadow-2xs hover:bg-[var(--bg-soft)] transition-colors"
          >
            {studentControlsOpen ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                <span>Hide Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                <span>Show Controls</span>
              </>
            )}
          </button>
          {!studentControlsOpen && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">{saveLabel}</span>
              {studentTab === 'mine' && (
                <button
                  type="button"
                  className={cn(ready ? secondary : primary, 'h-7 gap-1 px-2 text-[11px]')}
                  onClick={() => { dirty.current = true; setReady((r) => !r) }}
                  aria-pressed={ready}
                >
                  <Check className="h-3 w-3" />
                  <span>{ready ? 'Ready' : 'Mark ready'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {studentControlsOpen && (
          <>
            {teacherDoc?.broadcasting && (
              <div className="flex items-center gap-2 rounded-lg bg-[var(--emerald-tint)] px-3 py-1.5 sm:py-2 text-xs font-semibold text-[var(--emerald-dark)]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--emerald)] shrink-0" />
                <span className="truncate">Teacher is broadcasting live board</span>
              </div>
            )}
            {session && (
              meeting?.active && meeting.meet_url ? (
                <button
                  type="button"
                  onClick={() => window.open(meeting.meet_url!, '_blank', 'noopener,noreferrer')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-600 transition-colors"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                  Join Online Session
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 cursor-not-allowed">
                  <span className="text-slate-400">📹</span>
                  <span className="text-xs text-slate-500">Online Session: Waiting for teacher to start...</span>
                </div>
              )
            )}
            {sharedCollab && studentTab !== 'shared' && !sharedUnavailable && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 rounded-xl border border-[var(--emerald)] bg-[var(--emerald-tint)] p-2 sm:p-3.5 shadow-2xs">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <span className="flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-[var(--emerald)] text-white text-xs sm:text-base">
                    📢
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[var(--navy)] truncate sm:whitespace-normal">
                      📢 Teacher opened the Shared Class Canvas — all students collaborate together
                    </p>
                    <p className="text-xs text-slate-600 hidden sm:block">
                      Switch from your private slate to the shared class canvas.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentTab('shared')}
                  className="inline-flex h-7 sm:h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--emerald)] px-2.5 sm:px-3.5 text-xs font-bold text-white shadow-2xs hover:opacity-90 transition-opacity"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Join Shared Canvas</span>
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
              <div className="inline-flex max-w-full flex-nowrap overflow-x-auto whitespace-nowrap rounded-lg border border-[var(--line)] bg-white p-0.5" role="tablist" aria-label="Board">
                {studentTabs.filter(({ id }) => {
                if (id === 'shared') return !sharedUnavailable && (sharedCollab || studentTab === 'shared')
                if (id === 'teacher') return teacherDoc?.broadcasting === true
                return true
              }).map(({ id, label, shortLabel }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={studentTab === id}
                    onClick={() => setStudentTab(id)}
                    className={`shrink-0 rounded-md px-2 py-1.5 text-xs font-semibold sm:px-3 ${studentTab === id ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'text-slate-600'}`}
                  >
                    <span className="sm:hidden">{shortLabel}</span>
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 whitespace-nowrap sm:gap-3">
                <span className="text-[11px] text-slate-500 sm:text-xs">{saveLabel}</span>
                <button
                  type="button"
                  className={cn(secondary, 'max-sm:h-8 max-sm:px-2')}
                  onClick={handleOpenNewWindow}
                  title="Open in new window"
                  aria-label="Open in new window"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">New window</span>
                </button>
                {studentTab === 'mine' && (
                  <button type="button" className={cn(ready ? secondary : primary, 'max-sm:h-8 max-sm:gap-1 max-sm:px-2 max-sm:text-xs')} onClick={() => { dirty.current = true; setReady((r) => !r) }} aria-pressed={ready}>
                    <Check className="h-4 w-4" />
                    <span>{ready ? 'Ready' : 'Mark ready'} <span className="sr-only sm:not-sr-only">for review</span></span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {sharedUnavailable && <p role="status" className="text-xs text-slate-500">{SHARED_UNAVAILABLE_MESSAGE}</p>}
        {effectiveStudentTab === 'shared' && self ? (
          <SharedBoardPanel classId={klass.id} sessionId={sessionId} actor={{ staff: false, by: self.id, byName: firstNameOf(self.name, 'Student') }} studentId={self.id} onUnavailable={onSharedUnavailable} />
        ) : effectiveStudentTab === 'mine' ? (
          <div
            ref={canvasWrapperRef}
            className={
              isFullscreen
                ? 'fixed inset-0 z-[100] flex flex-col bg-[var(--bg,#f8fafc)] p-3 sm:p-4 space-y-2 overflow-hidden'
                : 'space-y-2'
            }
          >
            {isFullscreen && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--navy)]">
                    {session ? sessionHeading(session, klass.name) : `Class board - ${klass.name}`}
                  </span>
                  <span className="rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">
                    Full Screen Canvas
                  </span>
                  <span className="text-[11px] text-slate-500">{saveLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[var(--bg-soft)] transition-colors"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit full screen
                </button>
              </div>
            )}
            {pushedNotification && (
              <div className="flex items-center justify-between rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs font-medium text-indigo-900">
                <div className="flex items-center gap-2">
                  <Send className="h-3.5 w-3.5 text-indigo-600" />
                  <span>{pushedNotification}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPushedNotification(null)}
                  className="text-indigo-500 hover:text-indigo-800 font-bold ml-2 text-xs"
                >
                  Dismiss
                </button>
              </div>
            )}
            <WhiteboardToolbar {...mainTools} />
            {deckPages.length > 1 && (
              <WhiteboardPageNavigation
                pages={deckPages}
                activePageIndex={activePageIndex}
                viewMode={deckViewMode}
                filmstripOpen={filmstripOpen}
                onViewModeChange={setDeckViewMode}
                onPageChange={handleSwitchPage}
                onToggleFilmstrip={() => setFilmstripOpen((o) => !o)}
                onAddPage={() => {
                  setAddPageModalInitialTab('blank')
                  setAddPageModalOpen(true)
                }}
              />
            )}
            <BoardCanvas
              objects={hist.present}
              overlay={mineFeedback}
              template={template}
              templatePrompts={templatePrompts}
              backgroundUrl={backgroundUrl ?? undefined}
              tool={tool}
              onSelectTool={setTool}
              color={color}
              width={width}
              zoom={zoom}
              onZoomChange={setZoom}
              onChange={onChange}
              selectedId={selectedId}
              onSelectId={setSelectedId}
              className={isFullscreen ? 'flex-1 min-h-0' : undefined}
            />
            {(feedback[self?.id ?? '']?.length ?? 0) > 0 && <p className="text-xs font-semibold text-[var(--emerald-dark)]">Your teacher left feedback on your board.</p>}
          </div>
        ) : (
          <BoardCanvas
            objects={teacherDoc?.objects ?? []}
            template={teacherDoc?.template ?? 'blank'}
            templatePrompts={teacherDoc?.templatePrompts}
            backgroundUrl={teacherDoc?.backgroundUrl}
            tool="pen"
            color={color}
            width={width}
            zoom={zoom}
            onZoomChange={setZoom}
            readOnly
            onChange={() => {}}
            className={isFullscreen ? 'h-full flex-1 min-h-0' : 'min-h-[640px] h-[calc(100vh-190px)]'}
          />
        )}
      </div>
    )
  }

  // ---- teacher surface --------------------------------------------------------------------------

  type ClassroomMode = 'slates' | 'collaborative'
  const classroomMode: ClassroomMode = view === 'shared' ? 'collaborative' : 'slates'

  const classroomTabs: {
    id: View
    label: string
    title: string
    icon: typeof Presentation
    iconColor?: string
    disabled?: boolean
  }[] = [
    {
      id: 'board',
      label: 'Teacher Board',
      title: 'Teacher Board · Individual Slates (Private Desks)',
      icon: Presentation,
      iconColor: 'text-[var(--emerald)]',
    },
    {
      id: 'grid',
      label: 'Student Grid View',
      title: 'Student Grid View · Individual Slates',
      icon: LayoutGrid,
      iconColor: 'text-[var(--emerald)]',
    },
    {
      id: 'split',
      label: 'Split Screen',
      title: 'Split Screen · Teacher & Student',
      icon: Columns2,
      iconColor: 'text-[var(--emerald)]',
    },
    {
      id: 'shared',
      label: 'Collaborative Canvas',
      title: sharedUnavailable ? SHARED_UNAVAILABLE_MESSAGE : 'Collaborative Canvas · Everyone works together',
      icon: Users,
      iconColor: 'text-indigo-600',
      disabled: sharedUnavailable,
    },
  ]
  const currentTab = classroomTabs.find((t) => (t.id === 'shared' ? view === 'shared' : view === t.id)) ?? classroomTabs[0]
  const CurrentTabIcon = currentTab.icon
  const teacherCanvas = (
    <div
      ref={canvasWrapperRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[100] flex flex-col bg-[var(--bg,#f8fafc)] p-3 sm:p-4 space-y-2 overflow-hidden'
          : 'space-y-2'
      }
    >
      {isFullscreen && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--navy)]">
              {session ? sessionHeading(session, klass.name) : `Class board - ${klass.name}`}
            </span>
            <span className="rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">
              Full Screen Canvas
            </span>
            <span className="text-[11px] text-slate-500">{saveLabel}</span>
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[var(--bg-soft)] transition-colors"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit full screen
          </button>
        </div>
      )}
      <WhiteboardToolbar {...mainTools} />
      <WhiteboardPageNavigation
        pages={deckPages}
        activePageIndex={activePageIndex}
        viewMode={deckViewMode}
        filmstripOpen={filmstripOpen}
        onViewModeChange={setDeckViewMode}
        onPageChange={handleSwitchPage}
        onToggleFilmstrip={() => setFilmstripOpen((o) => !o)}
        onAddPage={() => {
          setAddPageModalInitialTab('blank')
          setAddPageModalOpen(true)
        }}
      />
      <WhiteboardFilmstrip
        pages={deckPages}
        activePageIndex={activePageIndex}
        open={filmstripOpen}
        onPageChange={handleSwitchPage}
        onMove={handleMovePage}
        onDuplicate={handleDuplicatePage}
        onDelete={handleDeletePage}
        onAddPage={() => {
          setAddPageModalInitialTab('blank')
          setAddPageModalOpen(true)
        }}
      />
      {deckViewMode === 'single' ? (
        <BoardCanvas
          objects={hist.present}
          template={template}
          templatePrompts={templatePrompts}
          backgroundUrl={backgroundUrl ?? undefined}
          onBackgroundChange={handleBackgroundChange}
          tool={tool}
          onSelectTool={setTool}
          color={color}
          width={width}
          zoom={zoom}
          onZoomChange={setZoom}
          onChange={onChange}
          selectedId={selectedId}
          onSelectId={setSelectedId}
          className={isFullscreen ? 'flex-1 min-h-0' : undefined}
        />
      ) : (
        <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
          {deckPages.map((page, idx) => {
            const isActive = idx === activePageIndex
            return (
              <div
                key={page.id}
                className={`rounded-xl border bg-white p-3 shadow-2xs transition-colors ${
                  isActive ? 'border-[var(--emerald)] ring-2 ring-[var(--emerald-tint)]' : 'border-[var(--line)]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-bold text-[var(--navy)]">
                      Page {idx + 1} of {deckPages.length}
                    </span>
                    <span className="text-xs font-semibold text-slate-700">{page.title || `Page ${idx + 1}`}</span>
                  </div>
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => handleSwitchPage(idx)}
                      className="rounded-md border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] shadow-2xs"
                    >
                      Focus / Edit Page
                    </button>
                  )}
                </div>
                {isActive ? (
                  <BoardCanvas
                    objects={hist.present}
                    template={template}
                    templatePrompts={templatePrompts}
                    backgroundUrl={backgroundUrl ?? undefined}
                    onBackgroundChange={handleBackgroundChange}
                    tool={tool}
                    onSelectTool={setTool}
                    color={color}
                    width={width}
                    zoom={zoom}
                    onZoomChange={setZoom}
                    onChange={onChange}
                    selectedId={selectedId}
                    onSelectId={setSelectedId}
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSwitchPage(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        handleSwitchPage(idx)
                      }
                    }}
                    className="cursor-pointer aspect-video w-full rounded-lg border border-[var(--line)] bg-white overflow-hidden"
                  >
                    <MiniBoard
                      template={template}
                      templatePrompts={templatePrompts}
                      backgroundUrl={page.backgroundUrl ?? undefined}
                      layers={[page.objects]}
                      label={`${page.title || `Page ${idx + 1}`} preview`}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
  const tile = (s: { id: string; name: string }) => {
    const sb = studentBoards[s.id]
    const status = sb?.status ?? 'active'
    return (
      <div key={s.id} className="space-y-2 rounded-[13px] border border-[var(--line)] bg-white p-3" data-testid="student-tile">
        <div className="flex items-center gap-2">
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-xs font-bold text-slate-600">
            {studentInitials(s.name)}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--navy)]">{s.name}</span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone[status]}`}>{STATUS_LABEL[status]}</span>
        </div>
        <MiniBoard template={sb?.doc.template ?? 'blank'} templatePrompts={sb?.doc.templatePrompts} backgroundUrl={sb?.doc.backgroundUrl ?? undefined} layers={layersFor(s.id)} label={`${s.name}'s board`} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => openFocus(s.id)}>
            <Focus className="h-3.5 w-3.5" />
            Focus / Annotate
          </button>
          <button type="button" className={secondary} onClick={() => { setNoteFor(s.id); setNoteText('') }}>
            <MessageSquarePlus className="h-3.5 w-3.5" />
            Quick Feedback Note
          </button>
        </div>
        {noteFor === s.id && (
          <div className="space-y-2 rounded-lg bg-[var(--bg-soft)] p-2">
            <label className="text-xs font-semibold text-slate-600" htmlFor={`note-${s.id}`}>
              Note for {s.name}
            </label>
            <textarea id={`note-${s.id}`} autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={2} maxLength={300} className="w-full rounded-md border border-[var(--line)] p-2 text-sm" placeholder="Great start. Show how you got 7." />
            <div className="flex gap-2">
              <button type="button" className={`${BOARD_BUTTON_NAVY} h-8 rounded-lg px-3 text-xs font-bold`} onClick={addQuickNote} disabled={!noteText.trim()}>
                Send note
              </button>
              <button type="button" className={secondary} onClick={() => setNoteFor(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Level 1: Top-Level Experience Tabs */}
      <div className="border-b border-[var(--line)] pb-3">
        <FolderTabs
          tabs={[
            { id: 'canvas', label: 'Live Canvas' },
            {
              id: 'boards',
              label: 'Saved Boards',
              badge: myBoards.length > 0 ? (
                <span className="ml-1 inline-flex items-center justify-center rounded-full bg-[var(--emerald)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {myBoards.length}
                </span>
              ) : undefined,
            },
          ]}
          activeTab={activeTab}
          onChange={(t) => setActiveTab(t as 'canvas' | 'boards')}
          accentColor="emerald"
          size="sm"
          ariaLabel="Whiteboard views"
        />
      </div>

      {/* Level 2: Board Title / Gallery Heading & New Board Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {activeTab === 'boards' ? (
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--navy)]" data-testid="whiteboard-heading">
                Saved Boards
              </h1>
              {myBoards.length > 0 && (
                <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {myBoards.length} {myBoards.length === 1 ? 'board' : 'boards'}
                </span>
              )}
            </div>
          ) : isTitleEditing ? (
            <input
              autoFocus
              onFocus={(e) => e.target.select()}
              className="text-2xl font-bold text-[var(--navy)] border-b-2 border-[var(--emerald)] bg-transparent outline-none w-full max-w-xl"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const v = titleDraft.trim() || defaultBoardTitle
                  setBoardTitle(v)
                  boardTitleRef.current = v
                  dirty.current = true
                  setIsTitleEditing(false)
                }
                if (e.key === 'Escape') {
                  setTitleDraft(boardTitle)
                  setIsTitleEditing(false)
                }
              }}
              onBlur={() => {
                const v = titleDraft.trim() || defaultBoardTitle
                setBoardTitle(v)
                boardTitleRef.current = v
                dirty.current = true
                setIsTitleEditing(false)
              }}
              maxLength={120}
              data-testid="whiteboard-heading"
            />
          ) : (
            <div className="flex items-center gap-2 group">
              <h1
                className="text-2xl font-bold text-[var(--navy)] cursor-pointer"
                data-testid="whiteboard-heading"
                onClick={() => {
                  setTitleDraft(boardTitle)
                  setIsTitleEditing(true)
                }}
                title="Click to edit board title"
              >
                {boardTitle}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(boardTitle)
                  setIsTitleEditing(true)
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:text-[var(--navy)] hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-colors"
                aria-label="Edit board title"
                title="Click to rename board"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Rename</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'boards' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPrepModalOpen(true)}
              className="gap-1.5 shadow-2xs font-semibold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-800"
            >
              <Calendar className="h-4 w-4 text-indigo-600" />
              <span>Prep for Session</span>
            </Button>
          )}
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleNewBoard}
            className="gap-1.5 shadow-2xs font-bold"
          >
            <Plus className="h-4 w-4" />
            <span>New Board</span>
          </Button>
        </div>
      </div>

      {/* When on the Saved Boards tab: Renders ONLY the Saved Boards gallery */}
      {activeTab === 'boards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500">
              Saved whiteboards and snapshots for {klass.name}
            </p>
          </div>

          {/* Segmented scope toggle: My Boards | Team Library */}
          {isTeacher && (
            <div className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5">
              <button
                type="button"
                onClick={() => setScopeFilter('mine')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  scopeFilter === 'mine'
                    ? 'bg-white text-[var(--navy)] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <User className="h-3.5 w-3.5" />
                My Boards ({myCount})
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('team')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  scopeFilter === 'team'
                    ? 'bg-white text-[var(--navy)] shadow-2xs'
                    : 'text-slate-500 hover:text-slate-700',
                )}
              >
                <Users className="h-3.5 w-3.5" />
                Team Library ({teamCount})
              </button>
            </div>
          )}

          {/* Filter toolbar */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--line)] bg-white p-3 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search input with search icon */}
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Search boards or sessions..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[var(--emerald)] transition-colors"
                  aria-label="Search boards"
                />
              </div>

              {/* Session Filter dropdown */}
              <div className="min-w-[160px]">
                <select
                  value={sessionFilter}
                  onChange={(e) => setSessionFilter(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]"
                  aria-label="Filter by session"
                >
                  <option value="all">All Sessions</option>
                  <option value="upcoming">🔮 Upcoming Sessions (Prep)</option>
                  <option value="past">📅 Past Sessions</option>
                  <option value="none">No Session (General)</option>
                  {classSessions.length > 0 && (
                    <optgroup label="Specific Sessions">
                      {upcomingSessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {dateLabel(s.starts_at)} - {s.title} (Upcoming)
                        </option>
                      ))}
                      {pastSessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {dateLabel(s.starts_at)} - {s.title} (Past)
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* Date Filter dropdown */}
              <div className="min-w-[130px]">
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | 'week' | 'month')}
                  className="w-full rounded-lg border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-[var(--emerald)]"
                  aria-label="Filter by date"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="week">Past 7 Days</option>
                  <option value="month">Past 30 Days</option>
                </select>
              </div>
            </div>

            {/* Filter result count & Reset filters button when active */}
            {isFilterActive && (
              <div className="flex items-center justify-between border-t border-[var(--line)] pt-2 text-xs text-slate-500">
                <span>
                  Showing {filteredBoards.length} of {myBoards.length} boards
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSessionFilter('all')
                    setDateFilter('all')
                    setSearchQuery('')
                  }}
                  className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>

          {myBoards.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--line)] bg-white p-10 text-center">
              <Folder className="h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-500">No saved boards yet</p>
              <p className="text-xs text-slate-400">Use &quot;New Board&quot; to save a snapshot of the current board and start fresh.</p>
              <button type="button" onClick={handleNewBoard} className={primary}>
                <Plus className="h-4 w-4" />
                Create First Board
              </button>
            </div>
          ) : filteredBoards.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--line)] bg-white p-10 text-center">
              <Folder className="h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-500">No boards match your filters</p>
              <p className="text-xs text-slate-400">Try adjusting your search or filter settings.</p>
              <button
                type="button"
                onClick={() => {
                  setSessionFilter('all')
                  setDateFilter('all')
                  setSearchQuery('')
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[var(--bg-soft)] transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredBoards.map((b) => {
                const boardSession = classSessions.find((s) => s.id === b.sessionId)
                const isFuture = boardSession ? new Date(boardSession.starts_at).getTime() > Date.now() : false
                return (
                  <div key={b.id} className="group rounded-2xl border border-[var(--line)] bg-white p-3.5 space-y-3 shadow-2xs hover:shadow-xs transition-all">
                    <div
                      className="group/preview relative aspect-video w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] overflow-hidden cursor-pointer hover:border-[var(--navy)]/50 transition-colors"
                      onClick={() => handleOpenBoard(b)}
                    >
                      <MiniBoard template={b.template} templatePrompts={b.templatePrompts} backgroundUrl={b.backgroundUrl ?? undefined} layers={[b.objects]} label={b.title} />
                      <div className="absolute inset-0 bg-slate-900/10 opacity-0 group-hover/preview:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-900/85 text-white text-xs font-medium shadow-sm backdrop-blur-xs">
                          Open in Canvas
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {/* Linked Session Pill */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {boardSession ? (
                          isFuture ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                              🔮 Upcoming: {dateLabel(boardSession.starts_at)} · {boardSession.title}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                              📅 Past: {dateLabel(boardSession.starts_at)} · {boardSession.title}
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">General Board</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate" title={b.title}>
                          {b.title}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[11px] text-slate-400">
                            {new Date(b.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            <User className="h-3 w-3 text-slate-400" />
                            {b.authorName || 'Teacher'}
                          </span>
                        </div>
                      </div>

                      {/* Quick "Change Session" / session selector on the card */}
                      <div className="pt-0.5">
                        <select
                          aria-label="Change session"
                          className="w-full text-xs rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-1 text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[var(--emerald)] truncate"
                          value={b.sessionId ?? ''}
                          onChange={(e) => {
                            const val = e.target.value || null
                            const updated = myBoards.map((item) => (item.id === b.id ? { ...item, sessionId: val, updatedAt: new Date().toISOString() } : item))
                            saveMyBoards(updated)
                          }}
                        >
                          <option value="">General Board (No Session)</option>
                          {upcomingSessions.length > 0 && (
                            <optgroup label="Upcoming Sessions">
                              {upcomingSessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  🔮 {dateLabel(s.starts_at)} - {s.title}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {pastSessions.length > 0 && (
                            <optgroup label="Past Sessions">
                              {pastSessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  📅 {dateLabel(s.starts_at)} - {s.title}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-0.5">
                        <button
                          type="button"
                          className="inline-flex h-8 px-2.5 items-center gap-1 rounded-lg border border-[var(--line)] bg-white text-xs font-medium text-slate-700 hover:bg-[var(--bg-soft)] transition-colors shadow-2xs"
                          onClick={() => handleOpenBoard(b)}
                        >
                          Open in Canvas
                        </button>

                        <div className="flex items-center gap-1">
                          {scopeFilter === 'team' && b.authorId && self?.id && b.authorId !== self.id ? (
                            <button
                              type="button"
                              title="Duplicate to My Boards"
                              aria-label="Duplicate to My Boards"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2 text-xs font-medium text-slate-600 hover:bg-[var(--bg-soft)] hover:text-slate-900 transition-colors shadow-2xs"
                              onClick={() => {
                                const clone: typeof b = { ...b, id: uid(), title: `${b.title} (My Copy)`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), authorId: self.id, authorName: self.name }
                                saveMyBoards([...myBoards, clone], clone)
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>My Copy</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              title="Duplicate"
                              aria-label="Duplicate"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-slate-600 hover:bg-[var(--bg-soft)] hover:text-slate-900 transition-colors shadow-2xs"
                              onClick={() => {
                                const clone: typeof b = { ...b, id: uid(), title: `${b.title} (Copy)`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), authorId: self?.id, authorName: self?.name }
                                saveMyBoards([...myBoards, clone], clone)
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span className="sr-only">Duplicate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            title="Export PNG"
                            aria-label="Export PNG"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-slate-600 hover:bg-[var(--bg-soft)] hover:text-slate-900 transition-colors shadow-2xs"
                            onClick={() => {
                              const snap = buildSnapshotExport({
                                title: b.title,
                                doc: { ...createEmptyBoard(b.template, b.templatePrompts, b.title, b.backgroundUrl ?? undefined), objects: b.objects, backgroundUrl: b.backgroundUrl ?? undefined },
                                pngDataUrl: exportBoardPng(b.template, [b.objects], b.templatePrompts, b.backgroundUrl ?? undefined),
                              })
                              const a = document.createElement('a')
                              a.href = snap.png_data_url
                              a.download = snap.filename
                              a.click()
                            }}
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span className="sr-only">Export PNG</span>
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            aria-label="Delete"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors shadow-2xs"
                            onClick={() => setBoardToDelete({ id: b.id, title: b.title })}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="sr-only">Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* When on the Live Canvas tab: Renders the Live Canvas Studio */}
      {activeTab === 'canvas' && (
        <>
          {unavailable && (
            <p role="status" className="rounded-lg bg-[var(--bg-soft)] p-3 text-xs text-slate-600">
              {disabledReason === 'disabled_by_admin'
                ? "Live sharing is turned off for this school in admin settings. Your board works locally and can still be saved to the session. Turn on 'Interactive Whiteboard & Live Sharing' in the Admin Panel to enable live student boards."
                : 'Live sharing is not switched on for this school yet. Your board works here and you can still save it to the session. Student boards will appear once sharing is on.'}
            </p>
          )}

          {/* Level 3: Consolidated Drawer */}
          <div className="relative rounded-xl border border-[var(--line)] bg-white p-2.5 pr-12 shadow-2xs space-y-2.5">
            {/* Fixed Row 1 (Selectors) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* 1. View ▾ Dropdown */}
              <div className="relative" ref={viewDropdownRef}>
                <button
                  type="button"
                  onClick={() => setViewDropdownOpen((prev) => !prev)}
                  aria-expanded={viewDropdownOpen}
                  aria-haspopup="listbox"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors shadow-2xs"
                  title="Switch classroom view"
                >
                  <CurrentTabIcon className={`h-3.5 w-3.5 ${currentTab.iconColor ?? ''}`} />
                  <span>{currentTab.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {viewDropdownOpen && (
                  <div
                    role="tablist"
                    aria-label="Classroom mode"
                    className="absolute left-0 top-full mt-1.5 z-50 min-w-[240px] rounded-xl border border-[var(--line)] bg-white p-1 shadow-lg space-y-0.5"
                  >
                    {classroomTabs.map((t) => {
                      const active = t.id === 'shared' ? view === 'shared' : view === t.id
                      const Icon = t.icon
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          disabled={t.disabled}
                          title={t.title}
                          onClick={() => {
                            if (t.id === 'shared') {
                              if (view !== 'shared') setView('shared')
                            } else {
                              setView(t.id)
                              setLastIndividualView(t.id)
                            }
                            setViewDropdownOpen(false)
                          }}
                          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors text-left disabled:cursor-not-allowed disabled:opacity-50 ${
                            active
                              ? 'bg-[var(--bg-soft)] text-[var(--navy)] font-bold'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${t.iconColor ?? ''}`} />
                          <div className="flex-1 min-w-0">
                            <div>{t.label}</div>
                            <div className="text-[10px] font-normal text-slate-400 truncate">{t.title}</div>
                          </div>
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--emerald)] shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* 2. Class Dropdown - MUST ALWAYS RENDER in position 2 across ALL schools */}
              <label className="text-xs font-semibold text-slate-600">
                <span className="sr-only">Class</span>
                <select
                  className={field}
                  value={klass.id}
                  onChange={(e) => onSelectClass?.(e.target.value)}
                  disabled={classes.length <= 1}
                  title={classes.length <= 1 ? `Class: ${klass.name || 'Default'}` : 'Select Class'}
                >
                  {classes.length > 0 ? (
                    classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class: {c.name}
                      </option>
                    ))
                  ) : (
                    <option value={klass.id}>
                      Class: {klass.name || 'Default'}
                    </option>
                  )}
                </select>
              </label>

              {/* 3. Session Dropdown */}
              <label className="text-xs font-semibold text-slate-600">
                <span className="sr-only">Session</span>
                <select
                  className={field}
                  value={session?.id ?? ''}
                  onChange={(e) => onSelectSession?.(e.target.value)}
                  title="Select Session"
                >
                  <option value="">Session: No session (class board)</option>
                  {classSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Session: {dateLabel(s.starts_at)} - {s.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Fixed Row 2 (Actions) */}
            {settingsOpen && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {/* 1. Online session controls */}
                {isTeacher && (
                  !meeting?.active ? (
                    <div className="inline-flex items-center rounded-lg border border-[var(--line)] bg-white shadow-2xs overflow-hidden">
                      <button
                        type="button"
                        disabled={meetingLoading || (!session && !targetSession)}
                        onClick={() => {
                          if (meeting?.meet_url) {
                            void handleMeetingAction('start', meeting.meet_url)
                          } else {
                            openMeetingModal()
                          }
                        }}
                        title={
                          meeting?.meet_url
                            ? `Start Online Session (${meeting.meet_url})`
                            : !session && targetSession
                            ? `Start online session for ${targetSession.title}`
                            : !session
                            ? 'No sessions scheduled for this class'
                            : 'Start Online Session'
                        }
                        className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 hover:bg-[var(--bg-soft)] transition-colors disabled:opacity-50"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Start Online Session
                        {meeting?.meet_url && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200 ml-0.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Linked
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={meetingLoading || (!session && !targetSession)}
                        onClick={() => openMeetingModal()}
                        title={meeting?.meet_url ? `Session meeting URL: ${meeting.meet_url} (click to view/edit)` : 'Set custom meeting URL'}
                        aria-label={meeting?.meet_url ? `Session meeting URL: ${meeting.meet_url}` : 'Set custom meeting URL'}
                        className={`inline-flex h-9 w-8 items-center justify-center border-l border-[var(--line)] transition-colors disabled:opacity-50 ${meeting?.meet_url ? 'text-emerald-600 bg-emerald-50/40 hover:bg-emerald-100' : 'text-slate-500 hover:text-slate-800 hover:bg-[var(--bg-soft)]'}`}
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 shadow-2xs overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          if (meeting.meet_url) {
                            window.open(meeting.meet_url, '_blank', 'noopener,noreferrer')
                          }
                        }}
                        title="Join Online Session (opens in new window)"
                        className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                        <Video className="h-3.5 w-3.5" />
                        Live: Join
                      </button>
                      <button
                        type="button"
                        onClick={() => openMeetingModal()}
                        title="Update meeting URL"
                        aria-label="Update meeting URL"
                        className="inline-flex h-9 w-8 items-center justify-center border-l border-emerald-200 text-emerald-600 hover:bg-emerald-100 transition-colors"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={meetingLoading}
                        onClick={() => void handleMeetingAction('end')}
                        title="End Online Session"
                        aria-label="End Online Session"
                        className="inline-flex h-9 items-center gap-1 border-l border-emerald-200 px-2.5 text-xs font-medium text-emerald-700 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">End</span>
                      </button>
                    </div>
                  )
                )}

                {/* 2. Broadcast Board */}
                {classroomMode === 'slates' && (
                  <button
                    type="button"
                    aria-pressed={broadcasting}
                    onClick={() => {
                      const next = !broadcasting
                      setBroadcasting(next)
                      dirty.current = true
                      void putBoard('teacher', null, hist.present, template, false, next)
                    }}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                      broadcasting
                        ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                        : 'border-[var(--line)] bg-white text-slate-600 hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    {broadcasting ? 'Broadcasting' : 'Broadcast Board'}
                  </button>
                )}

                {classroomMode === 'slates' && (
                  <button
                    type="button"
                    onClick={() => setPushModalOpen(true)}
                    title="Push this template, background, and drawing to all student slates"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-[var(--bg-soft)] transition-colors shadow-2xs"
                  >
                    <Send className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Push to Slates</span>
                  </button>
                )}

                {/* 3. Save to Session */}
                {classroomMode === 'slates' && (
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-slate-600 hover:text-slate-900 hover:bg-[var(--bg-soft)] transition-colors shadow-2xs shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-slate-600"
                    onClick={saveToSession}
                    disabled={busy || !session}
                    title={!session ? 'Select a session in the dropdown above to save' : 'Save to Session'}
                    aria-label="Save to Session"
                  >
                    <Save className="h-4 w-4 text-slate-700" />
                    <span className="sr-only">Save to Session</span>
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Icon: Pinned to bottom-right corner of Level 3 */}
            <button
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-slate-500 hover:bg-[var(--bg-soft)] hover:text-slate-800 transition-colors shadow-2xs"
              aria-expanded={settingsOpen}
              title={settingsOpen ? 'Hide Settings' : 'Show Settings'}
            >
              {settingsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span className="sr-only">{settingsOpen ? 'Hide Settings' : 'Show Settings'}</span>
            </button>
          </div>

          {/* Tier 2: Activity + utilities (individual slates only) */}
          {settingsOpen && classroomMode === 'slates' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  Template:
                  <select
                    className={`${field} cursor-pointer`}
                    value={template}
                    onChange={(e) => {
                      const nextTpl = e.target.value as BoardTemplate
                      dirty.current = true
                      setTemplate(nextTpl)
                      void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), hist.present, nextTpl, ready, isTeacher ? broadcasting : undefined, templatePrompts, backgroundUrl)
                    }}
                  >
                    {BOARD_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </label>
                {template === 'sentence_frame' && isTeacher && (
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => setShowPromptModal(true)}
                    title="Customize sentence starters / prompts"
                  >
                    Set prompts
                  </button>
                )}
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setShowThemeModal(true)}
                >
                  <PenTool className="h-3.5 w-3.5" /> <span>Theme Prompt</span>
                </button>

                {/* Level 4: Background Image Upload / Remove */}
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleBackgroundUpload}
                />
                <div ref={uploadDropdownRef} className="relative z-30">
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => setUploadDropdownOpen((o) => !o)}
                    title="Upload background image or document"
                    aria-expanded={uploadDropdownOpen}
                    aria-haspopup="menu"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </button>
                  {uploadDropdownOpen && (
                    <div
                      className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-xl"
                      role="menu"
                    >
                      <button
                        type="button"
                        className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-soft)]"
                        onClick={() => {
                          setUploadDropdownOpen(false)
                          bgFileInputRef.current?.click()
                        }}
                        role="menuitem"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--navy)]"><ImageIcon className="h-4 w-4 text-slate-500" /> Upload Background Image</span>
                        <span className="text-[11px] text-slate-500">Apply image to active canvas</span>
                      </button>
                      <button
                        type="button"
                        className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-soft)]"
                        onClick={() => {
                          setUploadDropdownOpen(false)
                          setAddPageModalInitialTab('upload')
                          setAddPageModalOpen(true)
                        }}
                        role="menuitem"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--navy)]"><FileText className="h-4 w-4 text-slate-500" /> Upload Worksheet PDF</span>
                        <span className="text-[11px] text-slate-500">Import multi-page PDF or slides</span>
                      </button>
                    </div>
                  )}
                </div>
                {backgroundUrl && (
                  <button
                    type="button"
                    className={`${secondary} text-red-600 hover:border-red-300`}
                    onClick={() => {
                      setBackgroundUrl(null)
                      backgroundUrlRef.current = null
                      setDeckPages((prev) =>
                        prev.map((p, idx) =>
                          idx === activePageIndexRef.current ? { ...p, backgroundUrl: null } : p
                        )
                      )
                      dirty.current = true
                      void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), hist.present, template, ready, isTeacher ? broadcasting : undefined, templatePrompts, null)
                    }}
                    title="Remove background image"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Remove Background</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500">{saveLabel}</span>
                <div ref={exportDropdownRef} className="relative z-30">
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => setExportOpen((o) => !o)}
                    aria-expanded={exportOpen}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  {exportOpen && (
                    <div className="absolute right-0 top-full z-50 mt-1 w-36 rounded-lg border border-[var(--line)] bg-white py-1 shadow-xl">
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                        onClick={() => { handleOpenNewWindow(); setExportOpen(false) }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        New window
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                        onClick={() => { download('png'); setExportOpen(false) }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        PNG
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--navy)] hover:bg-[var(--bg-soft)]"
                        onClick={() => { download('json'); setExportOpen(false) }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        JSON
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {sharedUnavailable && <p role="status" className="text-xs text-slate-500">{SHARED_UNAVAILABLE_MESSAGE}</p>}
      {message && (
        <div className="flex flex-wrap items-center gap-3">
          <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm font-medium ${message.tone === 'error' ? 'text-red-700' : 'text-[var(--emerald-dark)]'}`}>
            {message.text}
          </p>
          {message.tone === 'ok' && session && (
            <Link
              href={`/sessions?session=${session.id}&class=${klass.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View in Session Schedule
            </Link>
          )}
        </div>
      )}
      {classroomMode === 'slates' && saved && gradebookEnabled && saved.students.length > 0 && (
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-3">
          {!evidenceOpen ? (
            <button type="button" className={secondary} onClick={openEvidence}>
              <Paperclip className="h-3.5 w-3.5" />
              Attach as Gradebook Evidence
            </button>
          ) : (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[var(--navy)]">Attach as gradebook evidence</h2>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs font-semibold text-slate-600">
                  Student
                  <select className={`${field} mt-1 block`} value={evStudent} onChange={(e) => setEvStudent(e.target.value)}>
                    {saved.students.map((s) => (
                      <option key={s.student_id} value={s.student_id}>
                        {klass.students.find((x) => x.id === s.student_id)?.name ?? 'Student'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Skill
                  <select className={`${field} mt-1 block`} value={evSkill} onChange={(e) => setEvSkill(e.target.value)} disabled={!skills?.length}>
                    <option value="">{skills === null ? 'Loading skills...' : skills.length ? 'Choose a skill' : 'No skills for this class'}</option>
                    {(skills ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Level
                  <select className={`${field} mt-1 block`} value={evLevel} onChange={(e) => setEvLevel(Number(e.target.value))}>
                    {([0, 1, 2, 3, 4] as const).map((l) => (
                      <option key={l} value={l}>
                        {l} - {LEVEL_LABELS[l]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-48 flex-1 text-xs font-semibold text-slate-600">
                  Note
                  <input className={`${field} mt-1 block w-full`} value={evNote} maxLength={300} onChange={(e) => setEvNote(e.target.value)} placeholder="Optional" />
                </label>
                <button type="button" className={`${BOARD_BUTTON_NAVY} h-9 rounded-lg px-4 text-xs font-bold disabled:opacity-50`} onClick={attachEvidence} disabled={!evSkill || !evStudent}>
                  Attach evidence
                </button>
              </div>
              {evMessage && (
                <p role={evMessage.tone === 'error' ? 'alert' : 'status'} className={`text-xs font-medium ${evMessage.tone === 'error' ? 'text-red-700' : 'text-[var(--emerald-dark)]'}`}>
                  {evMessage.text}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {settingsOpen && classroomMode === 'slates' && view === 'board' && klass.students.length > 0 && (
        <div className="flex items-center gap-3" aria-label="Participants">
          <div className="flex -space-x-1.5">
            {klass.students.slice(0, 5).map((s, i) => {
              const avatarColor = PARTICIPANT_COLORS[i % PARTICIPANT_COLORS.length]
              return (
                <span
                  key={s.id}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white"
                  style={{ background: avatarColor }}
                  title={s.name}
                >
                  {studentInitials(s.name)}
                </span>
              )
            })}
            {klass.students.length > 5 && (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[9px] font-bold text-slate-600">
                +{klass.students.length - 5}
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-[var(--navy)]">
            👥 {klass.students.length} student{klass.students.length !== 1 ? 's' : ''}
          </span>
          {klass.students.filter((s) => studentBoards[s.id]?.status === 'drawing').length > 0 && (
            <span className="flex items-center gap-1 text-xs text-[var(--emerald-dark)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--emerald)]" />
              {klass.students.filter((s) => studentBoards[s.id]?.status === 'drawing').length} drawing
            </span>
          )}
          <button
            type="button"
            className="text-xs font-medium text-[var(--navy)] underline-offset-2 hover:underline"
            onClick={() => {
              setView('grid')
              setLastIndividualView('grid')
            }}
          >
            View grid →
          </button>
        </div>
      )}

      {classroomMode === 'slates' && view === 'board' && teacherCanvas}

      {classroomMode === 'collaborative' && (
        <SharedBoardPanel
          classId={klass.id}
          sessionId={sessionId}
          actor={{ staff: true, by: '', byName: 'Teacher' }}
          onUnavailable={onSharedUnavailable}
          onSwitchView={(v) => {
            setView(v)
            setLastIndividualView(v)
          }}
        />
      )}

      {classroomMode === 'slates' && view === 'grid' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            Grid
            {([2, 3] as const).map((n) => (
              <button key={n} type="button" aria-pressed={gridSize === n} onClick={() => setGridSize(n)} className={`rounded-md border px-2.5 py-1 ${gridSize === n ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-[var(--line)] bg-white'}`}>
                {n}x{n}
              </button>
            ))}
            <span className="font-normal text-slate-500">{klass.students.length} students</span>
          </div>
          {klass.students.length === 0 ? (
            <p className="rounded-xl border border-[var(--line)] bg-white p-6 text-sm text-slate-500">No students are enrolled in {klass.name} yet.</p>
          ) : (
            <div className={`grid gap-3 ${gridSize === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>{klass.students.map(tile)}</div>
          )}
        </div>
      )}

      {classroomMode === 'slates' && view === 'split' && (
        <div className="grid gap-3 xl:grid-cols-2">
          {teacherCanvas}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              Student
              <select className={field} value={splitStudentId} onChange={(e) => setSplitStudentId(e.target.value)}>
                {klass.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {klass.students.find((s) => s.id === splitStudentId) ? tile(klass.students.find((s) => s.id === splitStudentId)!) : <p className="text-sm text-slate-500">No students to show.</p>}
          </div>
        </div>
      )}

      {showPromptModal && (
        <CustomizePromptsModal
          prompts={templatePrompts}
          onApply={(next) => {
            setTemplatePrompts(next)
            dirty.current = true
            void putBoard(isTeacher ? 'teacher' : 'student', isTeacher ? null : (self?.id ?? null), hist.present, template, ready, isTeacher ? broadcasting : undefined, next)
          }}
          onClose={() => setShowPromptModal(false)}
        />
      )}
      {showThemeModal && (
        <ThemePromptModal
          onSubmit={(q) => {
            const starterText = themePromptText(q)
            const starterObj: BoardObject = {
              id: uid(),
              type: 'text',
              variant: 'sticky',
              color: '#fbbf24',
              x: 120,
              y: 80,
              text: starterText,
              size: 20,
            }
            onChange([...hist.present, starterObj])
          }}
          onClose={() => setShowThemeModal(false)}
        />
      )}
      </>
      )}
      {focusStudent && (
        <div
          role="region"
          aria-label={`Annotate ${focusStudent.name}'s board`}
          className="fixed inset-0 z-50 flex flex-col bg-[var(--bg,#f8fafc)] p-4 space-y-3 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[var(--line)] bg-white px-4 py-3 shadow-sm">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className={secondary}
                onClick={() => setFocusId(null)}
                aria-label="Back to grid"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Student Grid
              </button>
              <div className="hidden h-5 w-px bg-[var(--line)] sm:block" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--navy)]">{focusStudent.name}</h2>
                  <span className="rounded-full bg-[var(--emerald-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">
                    Feedback Layer Active
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Your feedback is drawn on its own layer over their work. They see it live on their board.
                </p>
              </div>
            </div>
            <button
              type="button"
              className={`${BOARD_BUTTON_NAVY} h-9 rounded-lg px-4 text-xs font-bold`}
              onClick={() => setFocusId(null)}
            >
              <Check className="mr-1.5 h-3.5 w-3.5" />
              Done
            </button>
          </div>
          <WhiteboardToolbar {...feedbackTools} />
          <BoardCanvas
            objects={fbHist.present}
            underlay={[studentBoards[focusStudent.id]?.doc.objects ?? []]}
            template={studentBoards[focusStudent.id]?.doc.template ?? 'blank'}
            backgroundUrl={studentBoards[focusStudent.id]?.doc.backgroundUrl ?? undefined}
            tool={tool}
            onSelectTool={setTool}
            color={color}
            width={width}
            zoom={zoom}
            onZoomChange={setZoom}
            onChange={(next) => changeFeedback((h) => commit(h, next))}
            className="flex-1 min-h-0"
          />
        </div>
      )}
      {pushModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setPushModalOpen(false)}>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 max-w-md w-full shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h2 className="text-base font-bold text-[var(--navy)]">Push Board to Student Slates</h2>
              <p className="mt-1 text-sm text-slate-500">
                Distribute your template, background, and model objects to all enrolled students in {klass.name}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-slate-700">
                {session ? `Session: ${session.title}` : `Class Board (${klass.name})`}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                <Users className="h-3 w-3" />
                {klass.students.length} student{klass.students.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 px-0.5">
                <span>
                  Target Students ({selectedPushStudentIds.size} of {klass.students.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedPushStudentIds.size === klass.students.length) {
                      setSelectedPushStudentIds(new Set())
                    } else {
                      setSelectedPushStudentIds(new Set(klass.students.map((s) => s.id)))
                    }
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  {selectedPushStudentIds.size === klass.students.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>

              {klass.students.length > 0 ? (
                <div className="max-h-48 overflow-y-auto space-y-1.5 p-1 border rounded-xl border-slate-200 bg-slate-50/50">
                  {klass.students.map((s) => {
                    const isChecked = selectedPushStudentIds.has(s.id)
                    return (
                      <label
                        key={s.id}
                        className="flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-white cursor-pointer transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const next = new Set(selectedPushStudentIds)
                            if (e.target.checked) next.add(s.id)
                            else next.delete(s.id)
                            setSelectedPushStudentIds(next)
                          }}
                          className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                        />
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700 border border-indigo-200">
                          {studentInitials(s.name)}
                        </span>
                        <span className="text-sm font-medium text-slate-800 truncate">{s.name}</span>
                      </label>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic p-2">No students enrolled in this class.</p>
              )}
            </div>
            {deckPages.length > 1 && (
              <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5">
                <p className="text-xs font-bold text-indigo-950">Pages to Distribute</p>
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <label className="flex flex-1 items-center gap-2 rounded-lg border border-indigo-200 bg-white p-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      name="push-pages"
                      checked={pushSelection === 'all'}
                      onChange={() => setPushSelection('all')}
                      className="accent-indigo-600"
                    />
                    <span>All Pages (Full Packet - {deckPages.length} pages)</span>
                  </label>
                  <label className="flex flex-1 items-center gap-2 rounded-lg border border-indigo-200 bg-white p-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      name="push-pages"
                      checked={pushSelection === 'current'}
                      onChange={() => setPushSelection('current')}
                      className="accent-indigo-600"
                    />
                    <span>Current Page Only (Slide {activePageIndex + 1} of {deckPages.length})</span>
                  </label>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="flex items-start gap-3 rounded-xl border border-[var(--line)] p-3 cursor-pointer hover:bg-[var(--bg-soft)] transition-colors" onClick={() => setPushMode('merge')}>
                <input type="radio" name="push-mode" checked={pushMode === 'merge'} onChange={() => setPushMode('merge')} className="mt-0.5 accent-indigo-600" />
                <div>
                  <span className="text-sm font-semibold text-[var(--navy)]">Smart Merge (Recommended)</span>
                  <p className="text-xs text-slate-500 mt-0.5">Applies teacher background &amp; objects underneath existing student work without erasing their drawings.</p>
                </div>
              </label>
              <label className="flex items-start gap-3 rounded-xl border border-[var(--line)] p-3 cursor-pointer hover:bg-[var(--bg-soft)] transition-colors" onClick={() => setPushMode('overwrite')}>
                <input type="radio" name="push-mode" checked={pushMode === 'overwrite'} onChange={() => setPushMode('overwrite')} className="mt-0.5 accent-indigo-600" />
                <div>
                  <span className="text-sm font-semibold text-[var(--navy)]">Fresh Start / Overwrite</span>
                  <p className="text-xs text-slate-500 mt-0.5">Resets student slates completely to match this teacher canvas.</p>
                </div>
              </label>
            </div>
            {selectedPushStudentIds.size === 0 && (
              <p className="text-xs text-amber-600 text-right">Select at least 1 student to push slates.</p>
            )}
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPushModalOpen(false)}
                className="rounded-[10px] border border-[var(--line)] px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handlePushToSlates()}
                disabled={pushBusy || selectedPushStudentIds.size === 0}
                className="rounded-[10px] bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors disabled:opacity-50"
              >
                {pushBusy ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Pushing…
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5" />
                    Push to {selectedPushStudentIds.size} Slate{selectedPushStudentIds.size === 1 ? '' : 's'}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {meetingModalOpen && (
        <Dialog open={meetingModalOpen} onOpenChange={setMeetingModalOpen}>
          <DialogContent className="max-w-md rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-[var(--navy)]">Start Online Session</DialogTitle>
              <DialogDescription className="text-sm text-slate-500">
                Choose how to run the online session for your students.
              </DialogDescription>
            </DialogHeader>
            {meeting?.meet_url && (
              <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Video className="h-3.5 w-3.5 text-emerald-600" />
                    Configured Session Link
                  </span>
                  <span className="text-[10px] font-bold uppercase text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                    Active
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-emerald-800 break-all select-all">
                  {meeting.meet_url}
                </p>
              </div>
            )}
            <div className="mt-4 space-y-3">
              {googleConnected && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4 hover:border-[var(--navy)] transition-colors has-[:checked]:border-[var(--navy)] has-[:checked]:bg-[var(--bg-soft)]">
                  <input
                    type="radio"
                    name="meetingProvider"
                    value="google_meet"
                    checked={meetingProvider === 'google_meet'}
                    onChange={() => { setMeetingProvider('google_meet'); setUrlError(null) }}
                    className="mt-0.5 accent-[var(--navy)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--navy)]">Instant Video Room <span className="ml-1.5 rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--emerald-dark)]">Recommended</span></p>
                    <p className="mt-0.5 text-xs text-slate-500">Generates a video room accessible to all enrolled students and parents.</p>
                  </div>
                </label>
              )}
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4 hover:border-[var(--navy)] transition-colors ${!googleConnected || meetingProvider === 'custom' ? 'border-[var(--navy)] bg-[var(--bg-soft)]' : 'has-[:checked]:border-[var(--navy)] has-[:checked]:bg-[var(--bg-soft)]'}`}>
                {googleConnected && (
                  <input
                    type="radio"
                    name="meetingProvider"
                    value="custom"
                    checked={meetingProvider === 'custom'}
                    onChange={() => setMeetingProvider('custom')}
                    className="mt-0.5 accent-[var(--navy)]"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--navy)]">Custom Meeting Link</p>
                  <p className="mt-0.5 text-xs text-slate-500">Zoom, Microsoft Teams, or any other platform.</p>
                  {(!googleConnected || meetingProvider === 'custom') && (
                    <div className="mt-2.5">
                      <input
                        autoFocus
                        type="url"
                        value={customUrlInput}
                        onChange={(e) => { setCustomUrlInput(e.target.value); setUrlError(null) }}
                        placeholder="https://zoom.us/j/... or https://teams.microsoft.com/..."
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] focus:border-[var(--navy)] focus:outline-none"
                      />
                      {urlError && <p className="mt-1 text-xs text-red-600">{urlError}</p>}
                    </div>
                  )}
                  {!googleConnected && (
                    <p className="mt-2 text-xs text-slate-500">Connect your Google account in Settings &gt; Integrations to enable 1-click instant video rooms.</p>
                  )}
                </div>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setMeetingModalOpen(false)}
                className="rounded-[10px] border border-[var(--line)] px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleMeetingModalSubmit}
                className="rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--navy)]/90 transition-colors"
              >
                Start Session
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {boardToDelete && (
        <DeleteBoardModal
          title={boardToDelete.title}
          onConfirm={() => {
            saveMyBoards(myBoards.filter((x) => x.id !== boardToDelete!.id))
            deleteCloudBoard(boardToDelete!.id)
            setBoardToDelete(null)
          }}
          onClose={() => setBoardToDelete(null)}
        />
      )}
      {prepModalOpen && (
        <Dialog open={prepModalOpen} onOpenChange={setPrepModalOpen}>
          <DialogContent className="max-w-lg rounded-2xl p-6">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--navy)]">
                <Calendar className="h-5 w-5 text-indigo-600" />
                Prep for Session
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-500">
                Choose a class session to create a dedicated prep whiteboard.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 max-h-80 overflow-y-auto space-y-4 pr-1">
              {classSessions.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  No class sessions found for {klass.name}.
                </p>
              ) : (
                <>
                  {upcomingSessions.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                        Upcoming Sessions ({upcomingSessions.length})
                      </h3>
                      <div className="space-y-1.5">
                        {upcomingSessions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handlePrepForSession(s)}
                            className="w-full flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-left hover:bg-indigo-100/70 hover:border-indigo-200 transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 group-hover:text-indigo-900 truncate">
                                {s.title}
                              </p>
                              <p className="text-xs text-indigo-600 font-medium">
                                {dateLabel(s.starts_at)} · {new Date(s.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 rounded-lg px-2.5 py-1 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                              Prep Board
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {pastSessions.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Past Sessions ({pastSessions.length})
                      </h3>
                      <div className="space-y-1.5">
                        {pastSessions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handlePrepForSession(s)}
                            className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-left hover:bg-slate-100 hover:border-slate-300 transition-colors group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">
                                {s.title}
                              </p>
                              <p className="text-xs text-slate-500">
                                {dateLabel(s.starts_at)} · {new Date(s.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1 group-hover:bg-slate-700 group-hover:text-white transition-colors">
                              Prep Board
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setPrepModalOpen(false)}
                className="rounded-[10px] border border-[var(--line)] px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Close
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      <WhiteboardAddPageModal
        open={addPageModalOpen}
        initialTab={addPageModalInitialTab}
        onClose={() => setAddPageModalOpen(false)}
        onAddPages={handleAddPages}
      />
    </div>
  )
}

const PROMPT_PRESETS = [
  { label: 'Notice & Wonder', prompts: ['I notice', 'I wonder', 'Because'] },
  { label: 'Claim & Evidence', prompts: ['Claim:', 'Evidence:', 'Reasoning:'] },
  { label: 'Math Reflection', prompts: ['Strategy I used:', 'My solution is:', 'I know because:'] },
  { label: 'Story & Reading', prompts: ['In the text:', 'This reveals:', 'My connection:'] },
  { label: 'KWL', prompts: ['What I Know:', 'What I Wonder:', 'What I Learned:'] },
]

function CustomizePromptsModal({ prompts, onApply, onClose }: { prompts: string[]; onApply: (next: string[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState<string[]>(prompts.length > 0 ? [...prompts] : ['I notice', 'I wonder', 'Because'])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Customize sentence prompts">
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">Customize Sentence Prompts</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROMPT_PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => setRows([...p.prompts])} className="rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:border-[var(--emerald)] hover:bg-[var(--emerald-tint)]">
              {p.label}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                className="h-9 flex-1 rounded-lg border border-[var(--line)] bg-white px-2 text-sm text-[var(--navy)] focus:outline-none focus:border-[var(--emerald)]"
                value={r}
                maxLength={80}
                onChange={(e) => setRows(rows.map((x, j) => j === i ? e.target.value : x))}
                placeholder={`Prompt ${i + 1}`}
              />
              {rows.length > 1 && (
                <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="rounded-md p-1 text-slate-400 hover:bg-[var(--bg-soft)] hover:text-red-500" aria-label="Remove">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
        {rows.length < 5 && (
          <button type="button" onClick={() => setRows([...rows, ''])} className={secondary}>
            + Add prompt line
          </button>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button
            type="button"
            className={primary}
            onClick={() => {
              const cleaned = rows.map((r) => r.trim()).filter(Boolean)
              if (cleaned.length === 0) return
              onApply(cleaned)
              onClose()
            }}
            disabled={rows.every((r) => !r.trim())}
          >
            Apply Prompts
          </button>
        </div>
      </div>
    </div>
  )
}

function DeleteBoardModal({ title, onConfirm, onClose }: { title: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Delete saved board">
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">Delete Saved Board</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-slate-600">Are you sure you want to delete &ldquo;{title}&rdquo;? This action cannot be undone.</p>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-sm font-semibold text-white transition-colors" onClick={onConfirm}>Delete Board</button>
        </div>
      </div>
    </div>
  )
}

export { THEME_STARTERS, applyThemeStarter }

function ThemePromptModal({ onSubmit, onClose }: { onSubmit: (q: string) => void; onClose: () => void }) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add weekly theme question"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">Weekly Theme Question</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-slate-500">Enter the discussion or reflection question for students to brainstorm on this board.</p>
        <div className="flex flex-wrap gap-1.5">
          {THEME_STARTERS.map((s) => {
            const isActive = value.trim().startsWith(s) || value.startsWith(s)
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setValue((v) => applyThemeStarter(v, s))
                  inputRef.current?.focus()
                }}
                className={
                  isActive
                    ? 'rounded-full border border-emerald-500 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-500/20'
                    : 'rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:border-[var(--emerald)] hover:bg-[var(--emerald-tint)]'
                }
              >
                {s}
              </button>
            )
          })}
        </div>
        <textarea
          ref={inputRef}
          className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus:outline-none focus:border-[var(--emerald)] resize-none"
          rows={3}
          placeholder="e.g., How do living things change their environment?"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && value.trim()) { e.preventDefault(); onSubmit(value.trim()); onClose() } }}
        />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={secondary}>Cancel</button>
          <button
            type="button"
            className={primary}
            disabled={!value.trim()}
            onClick={() => { if (value.trim()) { onSubmit(value.trim()); onClose() } }}
          >
            Add to Board
          </button>
        </div>
      </div>
    </div>
  )
}
