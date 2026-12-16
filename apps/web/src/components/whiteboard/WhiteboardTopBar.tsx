'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Columns2,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Pencil,
  PenTool,
  Plus,
  Presentation,
  Radio,
  Save,
  Send,
  Users,
  Video,
  X,
} from 'lucide-react'
import { PARTICIPANT_COLORS, studentInitials } from '@/lib/whiteboard'

export type TopBarProps = {
  boardTitle: string
  onTitleChange: (title: string) => void
  onNewBoard: () => void
  classes: { id: string; name: string; students: { id: string; name: string }[] }[]
  selectedClass: { id: string; name: string; students: { id: string; name: string }[] }
  sessions: { id: string; class_id: string; title: string; starts_at: string }[]
  selectedSession: { id: string; title: string; starts_at: string } | null
  onSelectClass: (id: string) => void
  onSelectSession: (id: string) => void
  view: 'board' | 'grid' | 'split' | 'shared'
  onViewChange: (view: 'board' | 'grid' | 'split' | 'shared') => void
  sharedUnavailable?: boolean
  students: { id: string; name: string }[]
  meeting: { active: boolean; meet_url?: string | null } | null
  meetingLoading?: boolean
  meetingUnavailable?: boolean
  broadcasting?: boolean
  onToggleBroadcast?: () => void
  onStartMeeting?: () => void
  onJoinMeeting?: () => void
  onEndMeeting?: () => void
  onOpenMeetingModal?: () => void
  onPushToSlates?: () => void
  onSaveToSession?: () => void
  saveToSessionDisabled?: boolean
  classroomMode: 'slates' | 'collaborative'
  template: string
  templates: readonly { id: string; label: string }[]
  onTemplateChange: (id: string) => void
  onCustomizePrompts?: () => void
  onThemePrompt: () => void
  onUploadBackground: () => void
  onUploadPdf: () => void
  backgroundUrl: string | null
  onRemoveBackground: () => void
  onExportPng: () => void
  onExportJson: () => void
  onExportNewWindow: () => void
  saveLabel: string
  activeTab: 'canvas' | 'boards'
  onTabChange: (tab: 'canvas' | 'boards') => void
  boardCount: number
}

const field = 'h-8 rounded-lg border border-[var(--line)] bg-white px-2 text-xs text-[var(--navy)]'
const topBtn = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors sm:px-2.5'
const menuItem = 'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-[var(--bg-soft)] transition-colors text-left'

function usePopover() {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  const toggle = useCallback(() => setOpen((o) => !o), [])
  const close = useCallback(() => setOpen(false), [])

  return { ref, open, toggle, close }
}

const VIEW_MODES: {
  id: 'board' | 'grid' | 'split' | 'shared'
  label: string
  icon: typeof Presentation
  iconColor: string
}[] = [
  { id: 'board', label: 'Teacher Board', icon: Presentation, iconColor: 'text-[var(--emerald)]' },
  { id: 'grid', label: 'Student Grid', icon: LayoutGrid, iconColor: 'text-[var(--emerald)]' },
  { id: 'split', label: 'Split Screen', icon: Columns2, iconColor: 'text-[var(--emerald)]' },
  { id: 'shared', label: 'Collaborative Canvas', icon: Users, iconColor: 'text-indigo-600' },
]

export default function WhiteboardTopBar(p: TopBarProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(p.boardTitle)

  const capsule = usePopover()
  const liveClass = usePopover()
  const templates = usePopover()
  const exportMenu = usePopover()

  const commitTitle = () => {
    p.onTitleChange(draft)
    setEditing(false)
  }

  const classSessions = p.sessions.filter((s) => s.class_id === p.selectedClass.id)

  const isCanvas = p.activeTab === 'canvas'

  return (
    <div className="relative z-20 flex h-12 shrink-0 items-center gap-1 border-b border-[var(--line)] bg-white px-1 sm:gap-2 sm:px-3">
      {/* ── LEFT SIDE ── */}
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
        {/* 1. Tab switcher */}
        <div className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => p.onTabChange('canvas')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              isCanvas ? 'bg-white text-[var(--navy)] shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Canvas
          </button>
          <button
            type="button"
            onClick={() => p.onTabChange('boards')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              !isCanvas ? 'bg-white text-[var(--navy)] shadow-sm font-bold' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Boards{p.boardCount > 0 && (
              <span className="ml-1 inline-flex items-center justify-center rounded-full bg-[var(--emerald)] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                {p.boardCount}
              </span>
            )}
          </button>
        </div>

        {/* 2. Board Title (canvas tab only) */}
        {isCanvas && (
          editing ? (
            <input
              autoFocus
              onFocus={(e) => e.target.select()}
              className="w-full min-w-0 max-w-[200px] border-b-2 border-[var(--emerald)] bg-transparent text-sm font-bold text-[var(--navy)] outline-none"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle()
                if (e.key === 'Escape') { setDraft(p.boardTitle); setEditing(false) }
              }}
              onBlur={commitTitle}
              maxLength={120}
              data-testid="whiteboard-heading"
            />
          ) : (
            <button
              type="button"
              className="group flex min-w-0 items-center gap-1"
              onClick={() => { setDraft(p.boardTitle); setEditing(true) }}
              title="Click to rename board"
              data-testid="topbar-title"
            >
              <span className="text-sm font-bold text-[var(--navy)] truncate max-w-[200px]" data-testid="whiteboard-heading">{p.boardTitle}</span>
              <Pencil className="h-3 w-3 text-slate-400 group-hover:text-[var(--navy)] shrink-0 transition-colors" />
            </button>
          )
        )}

        {/* 3. New Board */}
        <button
          type="button"
          onClick={p.onNewBoard}
          className={`${topBtn} shrink-0`}
          title="New Board"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New Board</span>
        </button>

        {/* 4. Unified Classroom Capsule (Pattern 2) */}
        {isCanvas && (
          <div ref={capsule.ref} className="shrink-0 sm:relative">
            <button
              type="button"
              onClick={capsule.toggle}
              className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-1.5 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-slate-100 sm:px-3"
              aria-label={`Classroom: ${p.selectedClass.name} · ${p.selectedSession?.title || 'Class board'}`}
              aria-expanded={capsule.open}
              aria-haspopup="dialog"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="hidden max-w-[7rem] truncate sm:inline xl:max-w-[180px]">
                {p.selectedClass.name} &middot; {p.selectedSession?.title || 'Class Board'}
              </span>
              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
            </button>

            {capsule.open && (
              <div className="absolute top-full left-0 mt-1 w-72 rounded-xl border border-[var(--line)] bg-white p-3 shadow-xl space-y-3 z-50">
                {/* Class selector */}
                <label className="block text-xs font-semibold text-slate-600">
                  Class
                  <select
                    className={`${field} mt-1 block w-full`}
                    value={p.selectedClass.id}
                    onChange={(e) => { p.onSelectClass(e.target.value); capsule.close() }}
                    disabled={p.classes.length <= 1}
                  >
                    {p.classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>

                {/* Session selector */}
                <label className="block text-xs font-semibold text-slate-600">
                  Session
                  <select
                    className={`${field} mt-1 block w-full`}
                    value={p.selectedSession?.id ?? ''}
                    onChange={(e) => { p.onSelectSession(e.target.value); capsule.close() }}
                  >
                    <option value="">No session (Class board)</option>
                    {classSessions.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                  </select>
                </label>

                {/* Board Mode */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600">Board Mode</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {VIEW_MODES.map((m) => {
                      const active = p.view === m.id
                      const Icon = m.icon
                      const disabled = m.id === 'shared' && p.sharedUnavailable
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => { p.onViewChange(m.id); capsule.close() }}
                          className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-[var(--bg-soft)] text-[var(--navy)] ring-1 ring-[var(--emerald)]'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className={`h-3.5 w-3.5 shrink-0 ${m.iconColor}`} />
                          <span className="truncate">{m.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── RIGHT SIDE ── */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {/* 5. Student roster avatars */}
        {isCanvas && p.students.length > 0 && (
          <div className="hidden sm:flex items-center -space-x-1.5" title={`${p.students.length} student${p.students.length !== 1 ? 's' : ''}`}>
            {p.students.slice(0, 4).map((s, i) => (
              <span
                key={s.id}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white"
                style={{ background: PARTICIPANT_COLORS[i % PARTICIPANT_COLORS.length] }}
                title={s.name}
              >
                {studentInitials(s.name)}
              </span>
            ))}
            {p.students.length > 4 && (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[9px] font-bold text-slate-600">
                +{p.students.length - 4}
              </span>
            )}
          </div>
        )}

        {/* 6. Live Class / Broadcast popover */}
        {isCanvas && p.classroomMode === 'slates' && (
          <div ref={liveClass.ref} className="relative">
            <button
              type="button"
              onClick={liveClass.toggle}
              className={`${topBtn} ${p.meeting?.active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : ''}`}
              aria-expanded={liveClass.open}
              aria-haspopup="dialog"
              aria-label="Live Class"
            >
              {p.meeting?.active && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500 shrink-0" />}
              <Video className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{p.meeting?.active ? 'Live' : 'Live Class'}</span>
              <ChevronDown className="hidden h-3 w-3 opacity-60 sm:block" />
            </button>

            {liveClass.open && (
              <div className="absolute right-0 top-full mt-1 w-64 rounded-xl border border-[var(--line)] bg-white p-2.5 shadow-xl space-y-1.5 z-50">
                {/* Start / Join Online Session */}
                {p.meeting?.active ? (
                  <>
                    <button type="button" onClick={() => { p.onJoinMeeting?.(); liveClass.close() }} className={menuItem}>
                      <Video className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Join Online Session</span>
                      <span className="ml-auto flex items-center gap-1 text-[10px] text-emerald-600">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { p.onEndMeeting?.(); liveClass.close() }}
                      disabled={p.meetingLoading}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors text-left disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      End Session
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => { p.onStartMeeting?.(); liveClass.close() }}
                    disabled={p.meetingLoading || p.meetingUnavailable}
                    className={`${menuItem} disabled:opacity-50`}
                  >
                    <Video className="h-3.5 w-3.5 text-slate-500" />
                    Start Online Session
                  </button>
                )}

                {p.onOpenMeetingModal && (
                  <button
                    type="button"
                    onClick={() => { p.onOpenMeetingModal?.(); liveClass.close() }}
                    disabled={p.meetingLoading || p.meetingUnavailable}
                    className={`${menuItem} disabled:opacity-50`}
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
                    {p.meeting?.meet_url ? 'Edit meeting link' : 'Set meeting link'}
                  </button>
                )}

                <div className="h-px bg-[var(--line)]" />

                {/* Broadcast Board */}
                <button
                  type="button"
                  onClick={() => { p.onToggleBroadcast?.(); liveClass.close() }}
                  className={menuItem}
                >
                  <Radio className={`h-3.5 w-3.5 ${p.broadcasting ? 'text-[var(--emerald)]' : 'text-slate-500'}`} />
                  <span>{p.broadcasting ? 'Broadcasting' : 'Broadcast Board'}</span>
                  {p.broadcasting && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--emerald)]" />}
                </button>

                {/* Push to Slates */}
                <button
                  type="button"
                  onClick={() => { p.onPushToSlates?.(); liveClass.close() }}
                  className={menuItem}
                >
                  <Send className="h-3.5 w-3.5 text-indigo-600" />
                  Push to Slates
                </button>
              </div>
            )}
          </div>
        )}

        {/* 7. Templates & Media dropdown */}
        {isCanvas && p.classroomMode === 'slates' && (
          <div ref={templates.ref} className="relative">
            <button
              type="button"
              onClick={templates.toggle}
              className={topBtn}
              aria-expanded={templates.open}
              aria-haspopup="menu"
              aria-label="Templates and media"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Templates</span>
              <ChevronDown className="hidden h-3 w-3 opacity-60 sm:block" />
            </button>

            {templates.open && (
              <div className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-[var(--line)] bg-white py-1 shadow-xl z-50" role="menu">
                {p.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="menuitem"
                    onClick={() => { p.onTemplateChange(t.id); templates.close() }}
                    className={`${menuItem} ${p.template === t.id ? 'bg-[var(--bg-soft)] font-semibold' : ''}`}
                  >
                    {p.template === t.id && <Check className="h-3.5 w-3.5 text-[var(--emerald)]" />}
                    {p.template !== t.id && <span className="w-3.5" />}
                    {t.label}
                  </button>
                ))}

                <div className="my-1 h-px bg-[var(--line)]" />

                {p.onCustomizePrompts && (
                  <button type="button" role="menuitem" onClick={() => { p.onCustomizePrompts?.(); templates.close() }} className={menuItem}>
                    <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    Set prompts
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => { p.onThemePrompt(); templates.close() }} className={menuItem}>
                  <PenTool className="h-3.5 w-3.5 text-slate-500" />
                  Theme Prompt
                </button>
                <button type="button" role="menuitem" onClick={() => { p.onUploadBackground(); templates.close() }} className={menuItem}>
                  <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
                  Upload Background Image
                </button>
                <button type="button" role="menuitem" onClick={() => { p.onUploadPdf(); templates.close() }} className={menuItem}>
                  <FileText className="h-3.5 w-3.5 text-slate-500" />
                  Upload Worksheet PDF
                </button>

                {p.backgroundUrl && (
                  <>
                    <div className="my-1 h-px bg-[var(--line)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { p.onRemoveBackground(); templates.close() }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors text-left"
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove Background
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* 8. Export dropdown */}
        {isCanvas && p.classroomMode === 'slates' && (
          <div ref={exportMenu.ref} className="relative">
            <button
              type="button"
              onClick={exportMenu.toggle}
              className={topBtn}
              aria-expanded={exportMenu.open}
              aria-haspopup="menu"
              aria-label="Export"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Export</span>
              <ChevronDown className="hidden h-3 w-3 opacity-60 sm:block" />
            </button>

            {exportMenu.open && (
              <div className="absolute right-0 top-full mt-1 w-40 rounded-xl border border-[var(--line)] bg-white py-1 shadow-xl z-50" role="menu">
                {p.onSaveToSession && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { p.onSaveToSession?.(); exportMenu.close() }}
                    disabled={p.saveToSessionDisabled}
                    className={`${menuItem} disabled:opacity-50`}
                  >
                    <Save className="h-3.5 w-3.5" /> Save to Session
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => { p.onExportNewWindow(); exportMenu.close() }} className={menuItem}>
                  <ExternalLink className="h-3.5 w-3.5" /> New window
                </button>
                <button type="button" role="menuitem" onClick={() => { p.onExportPng(); exportMenu.close() }} className={menuItem}>
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <button type="button" role="menuitem" onClick={() => { p.onExportJson(); exportMenu.close() }} className={menuItem}>
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
              </div>
            )}
          </div>
        )}

        {/* 9. Save label */}
        {isCanvas && (
          <span className="text-[11px] text-slate-500 hidden lg:inline shrink-0">{p.saveLabel}</span>
        )}
      </div>
    </div>
  )
}
