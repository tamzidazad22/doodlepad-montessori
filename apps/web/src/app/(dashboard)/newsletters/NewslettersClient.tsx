'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  ImagePlus,
  Link2,
  Loader2,
  Mail,
  Megaphone,
  PenLine,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  MAX_BODY_LENGTH,
  MAX_IMAGE_CAPTION_LENGTH,
  MAX_IMAGE_URL_LENGTH,
  MAX_HEADING_LENGTH,
  MAX_SECTIONS,
  MAX_TITLE_LENGTH,
  presetRange,
  rangeError,
  renderNewsletterText,
  sectionOps,
  type BroadcastFormat,
  type Newsletter,
  type NewsletterSummary,
  type NewsletterSection,
} from '@/lib/newsletter'
import { CAMPAIGN_TEMPLATES, type CampaignTemplate } from '@/lib/newsletter-templates'
import { formatRange } from '@/lib/week-calendar'
import {
  formatScheduledFor,
  MAX_SCHEDULE_DAYS,
  schedulePresets,
  toDateAndTime,
  validateSchedule,
  zoneLabel,
} from '@/lib/newsletter-schedule'
import type { NewsletterSettings } from '@/lib/newsletter-settings'
import {
  AUDIENCE_TAG_LABELS,
  TARGET_AUDIENCE_OPTIONS,
  type AudienceGroup,
  type ExternalAudienceTag,
  type ExternalContact,
  type ProgramMember,
  type TargetAudienceKey,
} from '@/lib/external-audience'
import type { Program } from '@/lib/classes'
import NewsletterSectionSettings from './NewsletterSectionSettings'
import SubscribersAndSegmentsPanel, { type DatabaseContact, type SubscriberCounts } from './SubscribersAndSegmentsPanel'
import { RichContentEditor } from '@/components/ui/RichContentEditor'
import { RichContentRenderer } from '@/components/ui/RichContentRenderer'

type ClassOption = { id: string; name: string; program_id?: string | null }
type Editing = {
  id: string | null
  version: number
  status: Newsletter['status']
  scheduledFor?: string | null
  lastError?: string | null
  title: string
  dateFrom: string
  dateTo: string
  classId: string
  sections: NewsletterSection[]
  notes: string[]
  sentAt: string | null
  recipientCount: number | null
}
type Audience = { lookup: string; count: number; capped: boolean; emailConfigured: boolean } | { lookup: string; failed: true }
type Screen = { kind: 'list' } | { kind: 'setup' } | { kind: 'edit' }
type ListTab = 'newsletters' | 'campaigns' | 'audience'
type Status = { tone: 'ok' | 'error'; text: string } | null

const NOT_ON = "Broadcasts aren't switched on for this school yet. Ask your Doodlepad administrator."

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0F172A] bg-[var(--navy)] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#0F172A] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[var(--navy-hover)] hover:shadow-[5px_5px_0_#0F172A] active:translate-x-0 active:translate-y-0 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none'
const btnOutline =
  'inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0F172A] bg-white px-4 py-2 text-sm font-bold text-[#0F172A] shadow-[3px_3px_0_#0F172A] transition-all hover:bg-[#F8FAFC] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#0F172A] active:translate-x-0 active:translate-y-0 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none'
const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-[7px] border border-[#CBD5E1] bg-[#F1F5F9] px-4 py-2 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const btnIcon =
  'inline-flex h-9 w-9 items-center justify-center rounded-[7px] border border-[#CBD5E1] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-40'
const field =
  'w-full rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus-visible:border-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'
const card = 'rounded-[12px] border border-slate-200 bg-white p-4 sm:p-5 shadow-sm'
const methodCard =
  'rounded-[13px] border border-[var(--line)] bg-white p-4 text-left transition-colors hover:border-[var(--emerald)] hover:bg-[var(--bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sending: 'Sending',
  failed: 'Needs attention',
  sent: 'Sent',
}
const snapshot = (e: Editing) => JSON.stringify([e.title, e.dateFrom, e.dateTo, e.classId, e.sections])
const families = (n: number) => `${n} ${n === 1 ? 'family' : 'families'}`
const longDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : ''

type Reply<T> = { ok: true; data: T } | { ok: false; status: number; error: string }

async function request<T>(url: string, init?: RequestInit): Promise<Reply<T>> {
  let res: Response
  try {
    res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  } catch {
    return { ok: false, status: 0, error: 'You appear to be offline. Check your connection and try again.' }
  }
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error
    return { ok: false, status: res.status, error: message || (res.status === 503 ? NOT_ON : 'Something went wrong. Try again.') }
  }
  return { ok: true, data: body as T }
}

const MAX_PHOTOS = 8
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

/** Reads a photo and shrinks it to a web-sized JPEG data URL small enough to store with the draft. */
function photoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!IMAGE_TYPES.includes(file.type)) return reject(new Error('Choose a PNG, JPG, WebP or GIF photo.'))
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('That photo could not be read.'))
    reader.onload = () => {
      const original = String(reader.result)
      const img = new window.Image()
      img.onerror = () => reject(new Error('That photo could not be read.'))
      img.onload = () => {
        for (const [max, quality] of [[1000, 0.8], [800, 0.7], [600, 0.6]] as const) {
          const scale = Math.min(1, max / Math.max(img.width, img.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(img.width * scale))
          canvas.height = Math.max(1, Math.round(img.height * scale))
          canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
          const url = canvas.toDataURL('image/jpeg', quality)
          if (url.length <= MAX_IMAGE_URL_LENGTH) return resolve(url)
        }
        reject(new Error('That photo is too large. Try a smaller one.'))
      }
      img.src = original
    }
    reader.readAsDataURL(file)
  })
}

/** Text that is edited right where it is read: looks like page copy, shows an outline on hover and focus. */
function InlineText({
  value,
  onChange,
  readOnly,
  label,
  placeholder,
  className,
  max,
}: {
  value: string
  onChange: (next: string) => void
  readOnly: boolean
  label: string
  placeholder: string
  className: string
  max: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={label}
      title={readOnly ? undefined : 'Click to edit'}
      placeholder={placeholder}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange(e.target.value)}
      className={`block w-full resize-none overflow-hidden rounded-lg border border-transparent bg-transparent px-2 py-1 placeholder:text-slate-400 ${
        readOnly ? '' : 'cursor-text hover:border-[var(--line)] hover:bg-[var(--bg-soft)]/60 focus-visible:border-[var(--emerald)] focus-visible:bg-white'
      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${value.length > max ? 'border-red-300' : ''} ${className}`}
    />
  )
}

function Counter({ value, max }: { value: number; max: number }) {
  const over = value > max
  return (
    <span className={`text-xs ${over ? 'font-semibold text-red-700' : 'text-[var(--slate)]'}`}>
      {value} / {max}
      {over ? ' (too long)' : ''}
    </span>
  )
}

export default function NewslettersClient({
  classes,
  programs = [],
  today,
  schoolId = '',
  schoolName,
  initialSettings,
  timeZone,
  scheduleAvailable,
}: {
  classes: ClassOption[]
  programs?: Program[]
  today: string
  schoolId?: string
  schoolName: string
  initialSettings: NewsletterSettings
  /** The school's time zone: scheduled times are read and shown in it. */
  timeZone: string
  /** False until the schedule migration is applied; the Schedule send option is then hidden. */
  scheduleAvailable: boolean
}) {
  const [sectionSettings, setSectionSettings] = useState(initialSettings)
  const uid = useId()
  const [screen, setScreen] = useState<Screen>({ kind: 'list' })
  const [listTab, setListTab] = useState<ListTab>('newsletters')
  const [list, setList] = useState<NewsletterSummary[] | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [savedSnapshot, setSavedSnapshot] = useState('')
  const [audienceInfo, setAudienceInfo] = useState<Audience | null>(null)
  const [externalContacts, setExternalContacts] = useState<ExternalContact[]>([])
  const [allContacts, setAllContacts] = useState<DatabaseContact[]>([])
  const [subscriberCounts, setSubscriberCounts] = useState<SubscriberCounts | null>(null)
  const [loadingSubscribers, setLoadingSubscribers] = useState(true)
  const [audienceGroups, setAudienceGroups] = useState<AudienceGroup[]>([])
  const [loadingGroups, setLoadingGroups] = useState(true)
  const [targetAudiences, setTargetAudiences] = useState<TargetAudienceKey[]>(['enrolled'])
  const [targetGroupIds, setTargetGroupIds] = useState<string[]>([])
  const [targetProgramIds, setTargetProgramIds] = useState<string[]>([])
  const [selectedProgramMemberKeys, setSelectedProgramMemberKeys] = useState<Record<string, string[]>>({})
  const [programMembers, setProgramMembers] = useState<Record<string, ProgramMember[]>>({})
  const [loadingProgramMembers, setLoadingProgramMembers] = useState(false)
  const [openProgramPickerId, setOpenProgramPickerId] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [schedDate, setSchedDate] = useState('')
  const [schedTime, setSchedTime] = useState('08:00')
  const [editingRichId, setEditingRichId] = useState<string | null>(null)
  const [audienceMenuOpen, setAudienceMenuOpen] = useState(false)

  useEffect(() => {
    if (status?.tone === 'ok') {
      const timer = setTimeout(() => {
        setStatus(null)
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [status])

  const audienceMenuRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!audienceMenuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (!audienceMenuRef.current?.contains(event.target as Node)) setAudienceMenuOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAudienceMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [audienceMenuOpen])

  // Setup form
  const [broadcastFormat, setBroadcastFormat] = useState<BroadcastFormat>('weekly_roundup')
  const [campaignTitle, setCampaignTitle] = useState('')
  const [manualNewsletterTitle, setManualNewsletterTitle] = useState('School Newsletter')
  const [manualBuildMode, setManualBuildMode] = useState<'blank' | 'fetch'>('blank')
  const [preset, setPreset] = useState<'this_week' | 'last_week' | 'this_month' | 'custom'>('this_week')
  const initial = presetRange('this_week', today) ?? { from: today, to: today }
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [audience, setAudience] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiPhotos, setAiPhotos] = useState<{ name: string; url: string }[]>([])
  const [aiBusy, setAiBusy] = useState(false)
  const [creationMethod, setCreationMethod] = useState<'ai' | 'manual' | null>(null)

  const className = useCallback((id: string | null) => (id ? (classes.find((c) => c.id === id)?.name ?? 'A class') : 'All families'), [classes])

  const newsletterItems = useMemo(() => list?.filter((n) => n.date_from !== n.date_to) ?? [], [list])
  const campaignItems = useMemo(() => list?.filter((n) => n.date_from === n.date_to) ?? [], [list])
  const isCampaignTab = listTab === 'campaigns'
  const visibleItems = isCampaignTab ? campaignItems : newsletterItems

  const loadSubscribers = useCallback(async () => {
    setLoadingSubscribers(true)
    const res = await request<{ subscribers: ExternalContact[]; allContacts?: DatabaseContact[]; counts: SubscriberCounts }>('/api/newsletters/subscribers')
    setLoadingSubscribers(false)
    if (res.ok) {
      setExternalContacts(res.data.subscribers)
      if (res.data.allContacts) setAllContacts(res.data.allContacts)
      setSubscriberCounts(res.data.counts)
    }
  }, [])

  const loadAudienceGroups = useCallback(async () => {
    setLoadingGroups(true)
    const res = await request<{ groups: AudienceGroup[] }>('/api/newsletters/groups')
    setLoadingGroups(false)
    if (res.ok) {
      setAudienceGroups(res.data.groups)
    }
  }, [])

  const loadProgramMembers = useCallback(async () => {
    setLoadingProgramMembers(true)
    const res = await request<{ members: ProgramMember[] }>('/api/newsletters/program-members')
    setLoadingProgramMembers(false)
    if (res.ok && Array.isArray(res.data.members)) {
      const grouped: Record<string, ProgramMember[]> = {}
      for (const m of res.data.members) {
        if (!grouped[m.programId]) grouped[m.programId] = []
        grouped[m.programId].push(m)
      }
      setProgramMembers(grouped)
    }
  }, [])

  const loadList = useCallback(async () => {
    const res = await request<{ newsletters: NewsletterSummary[] }>('/api/newsletters')
    if (res.ok) {
      setList(res.data.newsletters)
      setUnavailable(false)
    } else if (res.status === 503) {
      setUnavailable(true)
      setList([])
    } else {
      setList([])
      setStatus({ tone: 'error', text: res.error })
    }
  }, [])

  useEffect(() => {
    void loadList()
    void loadSubscribers()
    void loadAudienceGroups()
    void loadProgramMembers()
  }, [loadList, loadSubscribers, loadAudienceGroups, loadProgramMembers])

  // How many families/subscribers a saved draft would reach. Only a count comes back, never an address.
  const getProgramAllAddresses = useCallback(
    (programId: string): string[] => {
      const members = programMembers[programId] || []
      return Array.from(new Set(members.map((m) => m.address.trim().toLowerCase()).filter(Boolean)))
    },
    [programMembers],
  )

  const isProgramMemberSelected = useCallback(
    (programId: string, address: string): boolean => {
      const selected = selectedProgramMemberKeys[programId]
      if (selected === undefined) return true
      return selected.includes(address.trim().toLowerCase())
    },
    [selectedProgramMemberKeys],
  )

  const toggleProgramMemberAddress = useCallback(
    (programId: string, address: string) => {
      const norm = address.trim().toLowerCase()
      setSelectedProgramMemberKeys((curr) => {
        const existing = curr[programId] ?? getProgramAllAddresses(programId)
        const next = existing.includes(norm)
          ? existing.filter((e) => e !== norm)
          : [...existing, norm]
        return { ...curr, [programId]: next }
      })
    },
    [getProgramAllAddresses],
  )

  const selectAllProgramMembers = useCallback(
    (programId: string) => {
      const all = getProgramAllAddresses(programId)
      setSelectedProgramMemberKeys((curr) => ({ ...curr, [programId]: all }))
    },
    [getProgramAllAddresses],
  )

  const deselectAllProgramMembers = useCallback((programId: string) => {
    setSelectedProgramMemberKeys((curr) => ({ ...curr, [programId]: [] }))
  }, [])

  function toggleTargetProgram(id: string) {
    setTargetProgramIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1 && targetAudiences.length === 0 && targetGroupIds.length === 0) return prev
        if (openProgramPickerId === id) setOpenProgramPickerId(null)
        return prev.filter((pid) => pid !== id)
      }
      return [...prev, id]
    })
  }

  const resolvedTargetMemberAddresses = useMemo(() => {
    if (targetProgramIds.length === 0) return []
    const hasCustom = targetProgramIds.some((pid) => selectedProgramMemberKeys[pid] !== undefined)
    if (!hasCustom) return []
    const allSelected = new Set<string>()
    for (const pid of targetProgramIds) {
      const addresses = selectedProgramMemberKeys[pid] ?? getProgramAllAddresses(pid)
      for (const a of addresses) allSelected.add(a)
    }
    return allSelected.size === 0 ? ['__none__'] : Array.from(allSelected)
  }, [targetProgramIds, selectedProgramMemberKeys, getProgramAllAddresses])

  const draftId =
    screen.kind === 'edit' && (editing?.status === 'draft' || editing?.status === 'scheduled' || editing?.status === 'failed')
      ? (editing.id ?? null)
      : null
  const audienceLookup = draftId
    ? `/api/newsletters/recipients?${new URLSearchParams({
        id: draftId,
        target_audiences: targetAudiences.join(','),
        target_group_ids: targetGroupIds.join(','),
        target_program_ids: targetProgramIds.join(','),
        target_member_addresses: resolvedTargetMemberAddresses.join(','),
      })}`
    : null
  useEffect(() => {
    if (!audienceLookup) return
    let cancelled = false
    void request<{ count: number; capped: boolean; emailConfigured: boolean }>(audienceLookup).then((res) => {
      if (cancelled) return
      setAudienceInfo(res.ok ? { lookup: audienceLookup, ...res.data } : { lookup: audienceLookup, failed: true })
    })
    return () => {
      cancelled = true
    }
  }, [audienceLookup])

  async function addSubscriberSingle(input: { name: string; email: string; tag: ExternalAudienceTag }): Promise<boolean> {
    setStatus(null)
    const res = await request<{ subscribers: ExternalContact[]; allContacts?: DatabaseContact[]; counts: SubscriberCounts }>('/api/newsletters/subscribers', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error })
      return false
    }
    setExternalContacts(res.data.subscribers)
    if (res.data.allContacts) setAllContacts(res.data.allContacts)
    setSubscriberCounts(res.data.counts)
    setStatus({ tone: 'ok', text: `${input.name} saved to ${AUDIENCE_TAG_LABELS[input.tag]}.` })
    return true
  }

  async function bulkImportSubscribers(contacts: Array<{ name: string; email: string; tag: ExternalAudienceTag }>): Promise<boolean> {
    setStatus(null)
    const res = await request<{ subscribers: ExternalContact[]; allContacts?: DatabaseContact[]; counts: SubscriberCounts; added: number; updated: number }>(
      '/api/newsletters/subscribers',
      {
        method: 'POST',
        body: JSON.stringify({ subscribers: contacts }),
      },
    )
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error })
      return false
    }
    setExternalContacts(res.data.subscribers)
    if (res.data.allContacts) setAllContacts(res.data.allContacts)
    setSubscriberCounts(res.data.counts)
    setStatus({ tone: 'ok', text: `Imported ${res.data.added} new and updated ${res.data.updated} existing subscribers.` })
    return true
  }

  async function removeSubscriber(id: string) {
    setStatus(null)
    const res = await request<{ subscribers: ExternalContact[]; allContacts?: DatabaseContact[]; counts: SubscriberCounts }>(
      `/api/newsletters/subscribers?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error })
      return
    }
    setExternalContacts(res.data.subscribers)
    if (res.data.allContacts) setAllContacts(res.data.allContacts)
    setSubscriberCounts(res.data.counts)
    setStatus({ tone: 'ok', text: 'Subscriber removed.' })
  }

  async function createAudienceGroup(input: { name: string; description?: string; members: string[] }): Promise<boolean> {
    setStatus(null)
    const res = await request<{ groups: AudienceGroup[] }>('/api/newsletters/groups', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error })
      return false
    }
    setAudienceGroups(res.data.groups)
    setStatus({ tone: 'ok', text: `Audience group "${input.name}" saved.` })
    return true
  }

  async function deleteAudienceGroup(id: string) {
    setStatus(null)
    const res = await request<{ groups: AudienceGroup[] }>(
      `/api/newsletters/groups?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    )
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error })
      return
    }
    setAudienceGroups(res.data.groups)
    setTargetGroupIds((prev) => prev.filter((gid) => gid !== id))
    setStatus({ tone: 'ok', text: 'Audience group deleted.' })
  }

  function toggleTargetGroup(id: string) {
    setTargetGroupIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1 && targetAudiences.length === 0 && targetProgramIds.length === 0) return prev
        return prev.filter((g) => g !== id)
      }
      return [...prev, id]
    })
  }

  async function copyPublicSubscribeLink() {
    const url = `${window.location.origin}/newsletters/subscribe${schoolId ? `?school=${encodeURIComponent(schoolId)}` : ''}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      setStatus({ tone: 'ok', text: 'Public subscribe link copied to clipboard.' })
      setTimeout(() => setCopiedLink(false), 2500)
    } catch {
      setStatus({ tone: 'ok', text: `Public subscribe link: ${url}` })
    }
  }

  function toggleTargetAudience(key: TargetAudienceKey) {
    setTargetAudiences((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1 && targetGroupIds.length === 0 && targetProgramIds.length === 0) return prev
        return prev.filter((k) => k !== key)
      }
      return [...prev, key]
    })
  }

  function resetTargets(audiences: TargetAudienceKey[]) {
    setTargetAudiences(audiences)
    setTargetProgramIds([])
    setTargetGroupIds([])
    setSelectedProgramMemberKeys({})
    setOpenProgramPickerId(null)
    setAudienceInfo(null)
  }

  function startSetup(format: BroadcastFormat) {
    setStatus(null)
    setBroadcastFormat(format)
    setCreationMethod(null)
    setCampaignTitle('')
    setManualNewsletterTitle('School Newsletter')
    setManualBuildMode('blank')
    setPreset('this_week')
    setFrom(initial.from)
    setTo(initial.to)
    setAudience('')
    setAiPrompt('')
    setAiPhotos([])
    resetTargets(['enrolled'])
    setScreen({ kind: 'setup' })
  }

  function startCampaignFromTemplate(template: CampaignTemplate) {
    setStatus(null)
    resetTargets(template.suggestedAudiences)
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title: template.defaultTitle,
      dateFrom: today,
      dateTo: today,
      classId: '',
      sections: template.sections.map((s) => ({ ...s })),
      notes: [],
      sentAt: null,
      recipientCount: null,
    })
    setSavedSnapshot('')
    setScreen({ kind: 'edit' })
  }

  function startBlankCampaign() {
    const title = campaignTitle.trim() || `${schoolName.trim() || 'School'} Announcement`
    setStatus(null)
    resetTargets(['enrolled', 'community'])
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title,
      dateFrom: today,
      dateTo: today,
      classId: '',
      sections: [
        { id: 'text-1', kind: 'text', heading: 'Announcement', body: '' },
        { id: 'cta-1', kind: 'cta', heading: 'Take action', body: '', button_text: 'Learn more', button_url: 'https://' },
      ],
      notes: [],
      sentAt: null,
      recipientCount: null,
    })
    setSavedSnapshot('')
    setScreen({ kind: 'edit' })
  }

  function startBlankNewsletter() {
    const title = manualNewsletterTitle.trim() || 'School Newsletter'
    setStatus(null)
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title,
      dateFrom: initial.from,
      dateTo: initial.to,
      classId: audience,
      sections: [
        { id: 'text-1', kind: 'text', heading: 'Welcome', body: '' },
        { id: 'text-2', kind: 'text', heading: 'Highlights', body: '' },
      ],
      notes: [],
      sentAt: null,
      recipientCount: null,
    })
    setSavedSnapshot('')
    setScreen({ kind: 'edit' })
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (confirming && !dialog.open) {
      dialog.showModal()
      cancelRef.current?.focus()
    } else if (!confirming && dialog.open) dialog.close()
  }, [confirming])

  function choosePreset(next: typeof preset) {
    setPreset(next)
    if (next !== 'custom') {
      const r = presetRange(next, today)
      if (r) {
        setFrom(r.from)
        setTo(r.to)
      }
    }
  }

  async function addAiPhotos(files: FileList | null) {
    if (!files) return
    const room = MAX_PHOTOS - aiPhotos.length
    const picked = Array.from(files).slice(0, Math.max(0, room))
    const added: { name: string; url: string }[] = []
    for (const f of picked) {
      try {
        added.push({ name: f.name, url: await photoToDataUrl(f) })
      } catch (e) {
        setStatus({ tone: 'error', text: `${f.name}: ${e instanceof Error ? e.message : 'could not be added.'}` })
      }
    }
    if (added.length) setAiPhotos((p) => [...p, ...added].slice(0, MAX_PHOTOS))
  }

  async function designWithAi() {
    const problem = rangeError(initial)
    if (problem) return setStatus({ tone: 'error', text: problem })
    if (!aiPrompt.trim()) return setStatus({ tone: 'error', text: 'Describe what this issue should highlight.' })
    setAiBusy(true)
    setStatus(null)
    const res = await request<{ title: string; sections: (NewsletterSection & { photoIndex?: number })[]; source: 'ai' | 'fallback' }>(
      '/api/newsletters/ai-generate',
      {
        method: 'POST',
        body: JSON.stringify({
          prompt: aiPrompt,
          fileDescriptions: aiPhotos.map((p) => p.name),
          dateFrom: initial.from,
          dateTo: initial.to,
          schoolName,
        }),
      },
    )
    setAiBusy(false)
    if (!res.ok) {
      if (res.status === 503) setUnavailable(true)
      return setStatus({ tone: 'error', text: res.error })
    }
    const sections = res.data.sections.map(({ photoIndex, ...section }) => {
      const photo = typeof photoIndex === 'number' ? aiPhotos[photoIndex] : undefined
      return photo ? { ...section, imageUrl: photo.url } : section
    })
    // Photos the designer did not place still go in the issue, each as its own photo story.
    const placed = new Set(res.data.sections.map((s) => s.photoIndex))
    aiPhotos.forEach((p, i) => {
      if (!placed.has(i) && sections.length < MAX_SECTIONS)
        sections.push({ id: `photo-${i + 1}`, kind: 'text', heading: 'Photo story', body: '', imageUrl: p.url })
    })
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title: res.data.title,
      dateFrom: initial.from,
      dateTo: initial.to,
      classId: '',
      sections,
      notes: res.data.source === 'fallback' ? ['The draft assistant was not available, so a starter layout was built from your description. Click any text to edit it.'] : [],
      sentAt: null,
      recipientCount: null,
    })
    setSavedSnapshot('')
    setScreen({ kind: 'edit' })
  }

  async function replacePhoto(id: string, file: File | undefined) {
    if (!file || !editing) return
    try {
      const url = await photoToDataUrl(file)
      setEditing((e) => (e ? { ...e, sections: sectionOps.setSectionImage(e.sections, id, url) } : e))
    } catch (e) {
      setStatus({ tone: 'error', text: e instanceof Error ? e.message : 'That photo could not be added.' })
    }
  }

  function addSection(kind: 'note' | 'photo' | 'announcement' | 'cta') {
    if (!editing) return
    if (kind === 'cta') {
      patch({ sections: sectionOps.addCtaSection(editing.sections) })
      return
    }
    const heading = kind === 'note' ? 'A note' : kind === 'photo' ? 'Photo story' : 'Announcement'
    patch({ sections: sectionOps.addTextSection(editing.sections, heading) })
  }

  async function buildDraft() {
    const problem = rangeError({ from, to })
    if (problem) return setStatus({ tone: 'error', text: problem })
    setBusy(true)
    setStatus(null)
    const res = await request<{
      draft: { title: string; sections: NewsletterSection[]; notes: string[] }
    }>('/api/newsletters/draft', { method: 'POST', body: JSON.stringify({ from, to, classId: audience || undefined }) })
    setBusy(false)
    if (!res.ok) {
      if (res.status === 503) setUnavailable(true)
      return setStatus({ tone: 'error', text: res.error })
    }
    setEditing({
      id: null,
      version: 0,
      status: 'draft',
      title: res.data.draft.title,
      dateFrom: from,
      dateTo: to,
      classId: audience,
      sections: res.data.draft.sections,
      notes: res.data.draft.notes,
      sentAt: null,
      recipientCount: null,
    })
    setSavedSnapshot('')
    setScreen({ kind: 'edit' })
  }

  async function open(id: string) {
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>(`/api/newsletters?id=${encodeURIComponent(id)}`)
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    const n = res.data.newsletter
    const opened: Editing = {
      id: n.id,
      version: n.version,
      status: n.status,
      title: n.title,
      dateFrom: n.date_from,
      dateTo: n.date_to,
      classId: n.class_id ?? '',
      sections: n.sections,
      notes: [],
      sentAt: n.sent_at,
      recipientCount: n.recipient_count,
      scheduledFor: n.scheduled_for ?? null,
      lastError: n.last_error ?? null,
    }
    resetTargets(['enrolled'])
    setEditing(opened)
    setScheduling(false)
    setSavedSnapshot(snapshot(opened))
    setScreen({ kind: 'edit' })
  }

  async function save() {
    if (!editing || editing.status !== 'draft') return
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>('/api/newsletters', {
      method: 'POST',
      body: JSON.stringify({
        id: editing.id ?? undefined,
        version: editing.id ? editing.version : undefined,
        classId: editing.classId || undefined,
        title: editing.title,
        dateFrom: editing.dateFrom,
        dateTo: editing.dateTo,
        sections: editing.sections,
      }),
    })
    setBusy(false)
    if (!res.ok) {
      return setStatus({
        tone: 'error',
        text: res.status === 409 ? 'Someone else changed this broadcast. Reopen it from the list to get the latest version, then redo your edits.' : res.error,
      })
    }
    const n = res.data.newsletter
    const next: Editing = { ...editing, id: n.id, version: n.version, title: n.title, sections: n.sections }
    setEditing(next)
    setSavedSnapshot(snapshot(next))
    setStatus({ tone: 'ok', text: 'Draft saved. It has not been sent.' })
    void loadList()
  }

  async function remove() {
    if (!editing?.id || editing.status !== 'draft') return
    if (!window.confirm('Delete this draft? This cannot be undone.')) return
    setBusy(true)
    const res = await request<{ deleted: boolean }>(`/api/newsletters?id=${encodeURIComponent(editing.id)}`, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    setEditing(null)
    setScreen({ kind: 'list' })
    setStatus({ tone: 'ok', text: 'Draft deleted.' })
    void loadList()
  }

  async function sendTest() {
    if (!editing?.id || editing.status !== 'draft') return
    setBusy(true)
    setStatus(null)
    const res = await request<{ test: boolean }>('/api/newsletters/send', {
      method: 'POST',
      body: JSON.stringify({ id: editing.id, version: editing.version, mode: 'test' }),
    })
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    setStatus({ tone: 'ok', text: 'Test sent to your own email address. Families were not emailed and the draft is unchanged.' })
  }

  async function sendToFamilies() {
    if (!editing?.id || !(editing.status === 'draft' || editing.status === 'scheduled' || editing.status === 'failed')) return
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter; recipients: number }>('/api/newsletters/send', {
      method: 'POST',
      body: JSON.stringify({
        id: editing.id,
        version: editing.version,
        mode: 'all',
        confirm: true,
        target_audiences: targetAudiences,
        target_group_ids: targetGroupIds,
        target_program_ids: targetProgramIds,
        target_member_addresses: resolvedTargetMemberAddresses,
      }),
    })
    setBusy(false)
    setConfirming(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    const n = res.data.newsletter
    setEditing({
      ...editing,
      status: 'sent',
      version: n.version,
      sentAt: n.sent_at,
      recipientCount: n.recipient_count ?? res.data.recipients,
      scheduledFor: null,
      lastError: null,
    })
    setStatus({ tone: 'ok', text: `Sending to ${families(res.data.recipients)} now. Delivery problems are logged.` })
    void loadList()
  }

  const presetsNow = scheduleAvailable ? schedulePresets(timeZone) : []

  function startScheduling() {
    if (!editing) return
    const existing = editing.scheduledFor ? toDateAndTime(editing.scheduledFor, timeZone) : null
    const first = presetsNow[0]
    setSchedDate(existing?.date ?? first?.date ?? today)
    setSchedTime(existing?.time ?? first?.time ?? '08:00')
    setStatus(null)
    setScheduling(true)
  }

  const schedCheck = scheduling ? validateSchedule({ date: schedDate, time: schedTime, timeZone }) : null

  async function submitSchedule() {
    if (!editing?.id || !schedCheck?.ok) return
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>('/api/newsletters/schedule', {
      method: 'POST',
      body: JSON.stringify({ id: editing.id, version: editing.version, date: schedDate, time: schedTime }),
    })
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    const n = res.data.newsletter
    setEditing({ ...editing, status: n.status, version: n.version, scheduledFor: n.scheduled_for ?? null, lastError: null })
    setScheduling(false)
    setStatus({ tone: 'ok', text: `Scheduled for ${formatScheduledFor(n.scheduled_for ?? '', timeZone)}. Families have not been emailed yet.` })
    void loadList()
  }

  async function cancelScheduled() {
    if (!editing?.id) return
    setBusy(true)
    setStatus(null)
    const res = await request<{ newsletter: Newsletter }>('/api/newsletters/schedule/cancel', {
      method: 'POST',
      body: JSON.stringify({ id: editing.id, version: editing.version }),
    })
    setBusy(false)
    if (!res.ok) return setStatus({ tone: 'error', text: res.error })
    const n = res.data.newsletter
    const back: Editing = { ...editing, status: 'draft', version: n.version, scheduledFor: null, lastError: null }
    setEditing(back)
    setSavedSnapshot(snapshot(back))
    setScheduling(false)
    setStatus({ tone: 'ok', text: 'Schedule cancelled. This is a draft again and has not been sent.' })
    void loadList()
  }

  const patch = (changes: Partial<Editing>) => setEditing((e) => (e ? { ...e, ...changes } : e))
  const readOnly = editing !== null && editing.status !== 'draft'
  const isScheduledState = editing?.status === 'scheduled' || editing?.status === 'failed' || editing?.status === 'sending'
  const dirty = editing ? editing.id === null || snapshot(editing) !== savedSnapshot : false
  const audienceNow = audienceInfo?.lookup === audienceLookup ? audienceInfo : null
  const known = audienceNow && !('failed' in audienceNow) ? audienceNow : null
  const sendBlocked = dirty
    ? 'Save your changes first. Only a saved draft can be sent.'
    : audienceNow === null
      ? 'Checking who this would reach...'
      : known === null
        ? 'We could not check who this would reach. Reload and try again.'
        : !known.emailConfigured
          ? "Email isn't set up yet, so nothing can be sent."
          : known.count === 0
            ? 'There are no families to send this to yet.'
            : ''
  const selectedAudienceCount = targetAudiences.length + targetGroupIds.length + targetProgramIds.length
  const selectedAudienceSummary = (() => {
    if (selectedAudienceCount === 1) {
      const audienceKey = targetAudiences[0]
      if (audienceKey) return TARGET_AUDIENCE_OPTIONS.find((option) => option.key === audienceKey)?.label ?? 'Target audience'
      const groupId = targetGroupIds[0]
      if (groupId) return audienceGroups.find((group) => group.id === groupId)?.name ?? 'Custom group'
      const programId = targetProgramIds[0]
      return programs.find((program) => program.id === programId)?.name ?? 'Program'
    }
    if (targetAudiences.includes('enrolled')) return `Active Enrolled Families + ${selectedAudienceCount - 1} more`
    return `${selectedAudienceCount} audiences selected`
  })()
  const audienceName = editing?.classId ? className(editing.classId) : 'All families'

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--navy)]">Newsletters &amp; Outreach</h1>
          <p className="mt-0.5 text-sm text-[var(--slate)]">
            School newsletters, campaign broadcasts, and audience management.
          </p>
        </div>
        {screen.kind === 'list' && (
          <div className="flex flex-wrap items-center gap-2.5">
            {listTab === 'audience' && (
              <button
                type="button"
                className={btnOutline}
                onClick={() => void copyPublicSubscribeLink()}
              >
                {copiedLink ? <Check className="h-4 w-4 text-[#0E9E72]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copiedLink ? 'Link copied' : 'Copy public subscribe link'}
              </button>
            )}
            {listTab === 'newsletters' && (
              <button
                type="button"
                className={btnPrimary}
                disabled={unavailable}
                onClick={() => startSetup('weekly_roundup')}
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> New newsletter
              </button>
            )}
            {listTab === 'campaigns' && (
              <button
                type="button"
                className={btnPrimary}
                disabled={unavailable}
                onClick={() => startSetup('campaign')}
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> New campaign
              </button>
            )}
          </div>
        )}
      </header>

      <div role="status" aria-live="polite" className={status ? '' : 'sr-only'}>
        {status && (
          <div
            className={`flex items-center justify-between gap-3 rounded-[12px] border-2 px-4 py-3 text-sm font-medium ${
              status.tone === 'error'
                ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[#10B981] bg-[#ECFDF5] text-[#0E9E72]'
            }`}
          >
            <span>
              {status.tone === 'error' ? 'Problem: ' : ''}
              {status.text}
            </span>
            <button
              type="button"
              onClick={() => setStatus(null)}
              aria-label="Dismiss notification"
              className="inline-flex shrink-0 rounded-md p-1 hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {unavailable && screen.kind === 'list' && (
        <div className={card}>
          <h2 className="text-base font-bold text-[#0F172A]">Broadcasts are not available yet</h2>
          <p className="mt-1 text-sm text-[#64748B]">{NOT_ON}</p>
        </div>
      )}

      {screen.kind === 'list' && !unavailable && (
        <div className="space-y-6">
          <div role="tablist" aria-label="Newsletter sections" className="relative flex flex-wrap gap-1 border-b border-[#E2E8F0]">
            <button
              type="button"
              role="tab"
              aria-selected={listTab === 'newsletters'}
              onClick={() => setListTab('newsletters')}
              className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
                listTab === 'newsletters'
                  ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                  : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Mail className="h-4 w-4" aria-hidden="true" /> Newsletters
              {list && (
                <span
                  className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
                    listTab === 'newsletters'
                      ? 'bg-[#ECFDF5] text-[#0E9E72]'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {newsletterItems.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={listTab === 'campaigns'}
              onClick={() => setListTab('campaigns')}
              className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
                listTab === 'campaigns'
                  ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                  : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" /> Campaign Broadcasts
              {list && (
                <span
                  className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
                    listTab === 'campaigns'
                      ? 'bg-[#ECFDF5] text-[#0E9E72]'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {campaignItems.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={listTab === 'audience'}
              onClick={() => setListTab('audience')}
              className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
                listTab === 'audience'
                  ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                  : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" /> Audience Management
              <span
                className={`inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold ${
                  listTab === 'audience'
                    ? 'bg-[#ECFDF5] text-[#0E9E72]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                {(subscriberCounts?.enrolled ?? 0) + (subscriberCounts?.totalExternal ?? externalContacts.length)}
              </span>
            </button>
          </div>

          <div>
            {listTab === 'audience' ? (
              <SubscribersAndSegmentsPanel
                contacts={externalContacts}
                allContacts={allContacts}
                counts={subscriberCounts}
                loading={loadingSubscribers}
                audienceGroups={audienceGroups}
                loadingGroups={loadingGroups}
                onAddSingle={addSubscriberSingle}
                onBulkImport={bulkImportSubscribers}
                onDelete={removeSubscriber}
                onCreateGroup={createAudienceGroup}
                onDeleteGroup={deleteAudienceGroup}
              />
            ) : (
              <div className="space-y-5">
                <section aria-labelledby={`${uid}-list`}>
                  <h2 id={`${uid}-list`} className="text-base font-bold text-[#0F172A]">
                    {isCampaignTab ? 'Your campaign broadcasts' : 'Your newsletters'}
                  </h2>
                  {list === null ? (
                    <p className="mt-3 text-sm text-[#64748B]">
                      {isCampaignTab ? 'Loading your campaign broadcasts...' : 'Loading your newsletters...'}
                    </p>
                  ) : visibleItems.length === 0 ? (
                    <p className="mt-3 text-sm text-[#64748B]">
                      {isCampaignTab
                        ? 'No campaign broadcasts yet. Choose New campaign to launch an announcement, summer camp promo, or open house.'
                        : 'No newsletters yet. Choose New newsletter to build your first issue.'}
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-[12px] border border-[#E2E8F0]">
                      {visibleItems.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => void open(n.id)}
                            disabled={busy}
                            className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
                          >
                            <span>
                              <span className="block text-sm font-bold text-[#0F172A]">{n.title}</span>
                              <span className="block text-xs text-[#64748B]">
                                {formatRange(n.date_from, n.date_to)} · {className(n.class_id)}
                                {n.status === 'sent' && typeof n.recipient_count === 'number' ? ` · Delivered to ${n.recipient_count}` : ''}
                                {n.updated_at ? ` · Updated ${new Date(n.updated_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                              </span>
                            </span>
                            <span className="flex flex-col items-end gap-1">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                                  n.status === 'sent' || n.status === 'sending'
                                    ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                                    : n.status === 'scheduled'
                                      ? 'border-[#D97706]/30 bg-[#FFFBEB] text-[#D97706]'
                                      : n.status === 'failed'
                                        ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626]'
                                        : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]'
                                }`}
                              >
                                {(n.status === 'sent' || n.status === 'sending') && (
                                  <span className="h-1.5 w-1.5 rounded-[1px] bg-[#10B981]" aria-hidden="true" />
                                )}
                                {STATUS_LABEL[n.status] ?? 'Draft'}
                              </span>
                              {n.status === 'scheduled' && n.scheduled_for && (
                                <span className="text-xs text-[#64748B]">{formatScheduledFor(n.scheduled_for, timeZone)}</span>
                              )}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      )}

      {screen.kind === 'setup' && creationMethod === null && (
        <section className={`${card} space-y-4`} aria-labelledby={`${uid}-method`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${uid}-method`} className="text-base font-bold text-[var(--navy)]">
              {broadcastFormat === 'campaign' ? 'How would you like to create your campaign?' : 'How would you like to create your newsletter?'}
            </h2>
            <button type="button" className={btnSecondary} onClick={() => setScreen({ kind: 'list' })}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => setCreationMethod('ai')} className={methodCard}>
              <PenLine className="mb-2 h-5 w-5 text-[var(--slate)]" aria-hidden="true" />
              <span className="block text-sm font-bold text-[var(--navy)]">Build with AI</span>
              <span className="mt-1 block text-xs text-[var(--slate)]">
                {broadcastFormat === 'campaign'
                  ? 'Start with a campaign template and customize it for your school.'
                  : 'Describe what to highlight and add photos to design a weekly issue.'}
              </span>
            </button>
            <button type="button" onClick={() => setCreationMethod('manual')} className={methodCard}>
              <FileText className="mb-2 h-5 w-5 text-[var(--slate)]" aria-hidden="true" />
              <span className="block text-sm font-bold text-[var(--navy)]">Build manually</span>
              <span className="mt-1 block text-xs text-[var(--slate)]">
                {broadcastFormat === 'campaign'
                  ? 'Start a blank campaign and write your own announcement.'
                  : 'Choose whether to fetch content from available information or start with a blank slate.'}
              </span>
            </button>
          </div>
        </section>
      )}

      {screen.kind === 'setup' && creationMethod !== null && (
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || aiBusy}
          onClick={() => {
            setStatus(null)
            setCreationMethod(null)
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Change method
        </button>
      )}

      {screen.kind === 'setup' && broadcastFormat === 'campaign' && creationMethod === 'ai' && (
        <section className={`${card} space-y-4`} aria-labelledby={`${uid}-templates`}>
          <div>
            <h2 id={`${uid}-templates`} className="text-base font-bold text-[#0F172A]">
              Campaign Templates
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Pick a pre-built campaign with call-to-action buttons and recommended audience segments.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {CAMPAIGN_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="flex flex-col justify-between rounded-[12px] border border-slate-200 bg-[#F8FAFC] p-4 shadow-sm">
                <div>
                  <span className="inline-block rounded-[6px] border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E9E72]">
                    {tpl.category}
                  </span>
                  <h3 className="mt-2 text-sm font-bold text-[#0F172A]">{tpl.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{tpl.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => startCampaignFromTemplate(tpl)}
                  className={`${btnPrimary} mt-4 w-full`}
                >
                  Use template
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {screen.kind === 'setup' && broadcastFormat === 'campaign' && creationMethod === 'manual' && (
        <section className={`${card} space-y-4`} aria-labelledby={`${uid}-blank-campaign`}>
          <h2 id={`${uid}-blank-campaign`} className="text-base font-bold text-[var(--navy)]">
            Start a blank campaign
          </h2>
          <label className="block max-w-md text-sm font-medium text-[var(--navy)]">
            Campaign title
            <input
              type="text"
              value={campaignTitle}
              onChange={(e) => setCampaignTitle(e.target.value)}
              placeholder="e.g., Spring Garden Workday & Potluck"
              className={`${field} mt-1`}
            />
          </label>
          <div>
            <button type="button" className={btnPrimary} onClick={startBlankCampaign}>
              Create blank campaign
            </button>
          </div>
        </section>
      )}

      {screen.kind === 'setup' && broadcastFormat === 'weekly_roundup' && creationMethod === 'ai' && (
        <section className={`${card} space-y-4`} aria-labelledby={`${uid}-studio`}>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]">
              <PenLine className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 id={`${uid}-studio`} className="text-base font-bold text-[#0F172A]">
              Broadcast Studio
            </h2>
          </div>
          <p className="text-sm text-[var(--slate)]">{formatRange(initial.from, initial.to)} · All families</p>
          <label className="block text-sm font-medium text-[var(--navy)]">
            What should this issue highlight? (e.g. Autumn festival, math work cycle, field trip)
            <textarea
              className={`${field} mt-1`}
              rows={3}
              maxLength={2000}
              value={aiPrompt}
              disabled={aiBusy}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Autumn festival, our new math work cycle, and the river field trip"
            />
          </label>
          <div>
            <p className="text-sm font-medium text-[var(--navy)]">Photos (optional, up to {MAX_PHOTOS})</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {aiPhotos.map((p, i) => (
                <div key={`${p.name}-${i}`} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.name} className="h-16 w-16 rounded-lg border border-[var(--line)] object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    disabled={aiBusy}
                    onClick={() => setAiPhotos((list) => list.filter((_, j) => j !== i))}
                    className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-[6px] border border-[#0F172A] bg-white text-[#0F172A] shadow-sm hover:bg-[#F1F5F9]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {aiPhotos.length < MAX_PHOTOS && (
                <label className={`${btnSecondary} cursor-pointer`}>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" /> Add photos
                  <input
                    type="file"
                    accept={IMAGE_TYPES.join(',')}
                    multiple
                    className="sr-only"
                    disabled={aiBusy}
                    onChange={(e) => {
                      void addAiPhotos(e.target.files)
                      e.target.value = ''
                    }}
                  />
                </label>
              )}
            </div>
            <p className="mt-2 text-xs text-[var(--slate)]">
              Only your description and the photo file names are sent to the designer. Photos stay in your browser until you save the draft.
            </p>
          </div>
          <button type="button" className={btnPrimary} onClick={() => void designWithAi()} disabled={aiBusy || busy || !aiPrompt.trim()}>
            {aiBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Designing your issue...
              </>
            ) : (
              <>
                <PenLine className="h-4 w-4" aria-hidden="true" /> Design Issue with AI
              </>
            )}
          </button>
        </section>
      )}

      {screen.kind === 'setup' && broadcastFormat === 'weekly_roundup' && creationMethod === 'manual' && (
        <section className={`${card} space-y-5`} aria-labelledby={`${uid}-setup`}>
          <div>
            <h2 id={`${uid}-setup`} className="text-base font-bold text-[var(--navy)]">
              Build manually
            </h2>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Choose whether to start with an empty newsletter or fetch highlights from your school information.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Manual newsletter starting point">
            <button
              type="button"
              aria-pressed={manualBuildMode === 'blank'}
              disabled={busy}
              onClick={() => setManualBuildMode('blank')}
              className={`relative rounded-[13px] border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                manualBuildMode === 'blank'
                  ? 'border-[#10B981] bg-[#ECFDF5] shadow-[2px_2px_0_#10B981] ring-1 ring-[#10B981]'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-[#F8FAFC]'
              }`}
            >
              {manualBuildMode === 'blank' && (
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#10B981] px-2 py-0.5 text-[10px] font-bold text-white">
                  <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" /> Selected
                </span>
              )}
              <FileText
                className={`mb-2 h-5 w-5 ${manualBuildMode === 'blank' ? 'text-[#0E9E72]' : 'text-[#64748B]'}`}
                aria-hidden="true"
              />
              <span className="block text-sm font-bold text-[var(--navy)]">Start with a blank slate</span>
              <span className="mt-1 block text-xs text-[var(--slate)]">
                Start with an empty newsletter and compose your own sections.
              </span>
            </button>
            <button
              type="button"
              aria-pressed={manualBuildMode === 'fetch'}
              disabled={busy}
              onClick={() => setManualBuildMode('fetch')}
              className={`relative rounded-[13px] border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                manualBuildMode === 'fetch'
                  ? 'border-[#10B981] bg-[#ECFDF5] shadow-[2px_2px_0_#10B981] ring-1 ring-[#10B981]'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-[#F8FAFC]'
              }`}
            >
              {manualBuildMode === 'fetch' && (
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#10B981] px-2 py-0.5 text-[10px] font-bold text-white">
                  <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" /> Selected
                </span>
              )}
              <CalendarClock
                className={`mb-2 h-5 w-5 ${manualBuildMode === 'fetch' ? 'text-[#0E9E72]' : 'text-[#64748B]'}`}
                aria-hidden="true"
              />
              <span className="block text-sm font-bold text-[var(--navy)]">Fetch from available information</span>
              <span className="mt-1 block text-xs text-[var(--slate)]">
                Auto-fill classroom highlights, weekly themes, and skills recorded in your school data.
              </span>
            </button>
          </div>

          {manualBuildMode === 'blank' ? (
            <div className="space-y-4 rounded-[12px] border border-[var(--line)] bg-[var(--bg)] p-4">
              <label className="block max-w-xl text-sm font-medium text-[var(--navy)]">
                Newsletter title
                <input
                  type="text"
                  value={manualNewsletterTitle}
                  maxLength={MAX_TITLE_LENGTH}
                  onChange={(e) => setManualNewsletterTitle(e.target.value)}
                  placeholder="e.g., Winter Term Community Newsletter"
                  className={`${field} mt-1`}
                />
              </label>
              <label className="block max-w-xl text-sm font-medium text-[var(--navy)]">
                Who is it for?
                <select className={`${field} mt-1`} value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="">All families</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className={btnPrimary} onClick={startBlankNewsletter} disabled={busy}>
                Create blank newsletter
              </button>
            </div>
          ) : (
            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg)] p-4">
              <fieldset>
                <legend className="text-sm font-semibold text-[var(--navy)]">Dates to cover</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['this_week', 'This week'],
                      ['last_week', 'Last week'],
                      ['this_month', 'This month'],
                      ['custom', 'Custom'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={preset === key}
                      onClick={() => choosePreset(key)}
                      className={`rounded-[7px] border px-3 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] ${
                        preset === key
                          ? 'border-2 border-[#0F172A] bg-[#ECFDF5] text-[#0E9E72]'
                          : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-[var(--navy)]">
                    From
                    <input
                      type="date"
                      className={`${field} mt-1`}
                      value={from}
                      onChange={(e) => {
                        setFrom(e.target.value)
                        setPreset('custom')
                      }}
                    />
                  </label>
                  <label className="block text-sm font-medium text-[var(--navy)]">
                    To
                    <input
                      type="date"
                      className={`${field} mt-1`}
                      value={to}
                      onChange={(e) => {
                        setTo(e.target.value)
                        setPreset('custom')
                      }}
                    />
                  </label>
                </div>
                <p className="mt-2 text-xs text-[var(--slate)]">Up to 93 days, so a weekly or a monthly broadcast both work.</p>
              </fieldset>
              <label className="mt-4 block text-sm font-medium text-[var(--navy)]">
                Who is it for?
                <select className={`${field} mt-1`} value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="">All families</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {externalContacts.length > 0 && (
                <p className="mt-2 text-xs text-[var(--slate)]">
                  {externalContacts.length} external {externalContacts.length === 1 ? 'contact' : 'contacts'} in your subscriber segments. You can target them in the next step.
                </p>
              )}
              <p className="mt-3 text-xs text-[var(--slate)]">
                Drafts only use whole-class facts, such as activity titles
                {sectionSettings.weeklyThemeEnabled ? ', the weekly theme' : ''}
                {sectionSettings.skillsEnabled ? ' and skills practised' : ''}. No child names, notes or attendance.
              </p>
              <NewsletterSectionSettings settings={sectionSettings} onSaved={setSectionSettings} />
              <button type="button" className={`${btnPrimary} mt-4`} onClick={() => void buildDraft()} disabled={busy}>
                {busy ? 'Fetching...' : 'Fetch & build draft'}
              </button>
            </div>
          )}

          <button type="button" className={btnSecondary} onClick={() => setScreen({ kind: 'list' })} disabled={busy}>
            Cancel
          </button>
        </section>
      )}

      {screen.kind === 'edit' && editing && (
        <section aria-label="Broadcast editor" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1.5 rounded-[7px] border-2 border-[#0F172A] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] shadow-[2px_2px_0_#0F172A] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#F8FAFC] active:translate-x-0 active:translate-y-0"
              onClick={() => {
                setScreen({ kind: 'list' })
                setEditing(null)
                setStatus(null)
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to broadcasts
            </button>
            <span className="text-sm text-[var(--slate)]">
              {formatRange(editing.dateFrom, editing.dateTo)} · {className(editing.classId || null)} ·{' '}
              <strong className="text-[var(--navy)]">{editing.status === 'sent' ? 'Sent (read only)' : isScheduledState ? `${STATUS_LABEL[editing.status]} (locked)` : editing.id ? 'Draft' : 'Unsaved draft'}</strong>
            </span>
          </div>

          {editing.status === 'sent' ? (
            <p className="rounded-[12px] border border-emerald-200 bg-[var(--emerald-tint)] px-4 py-3 text-sm font-semibold text-emerald-900">
              Sent to {families(editing.recipientCount ?? 0)}
              {editing.sentAt ? ` on ${longDate(editing.sentAt)}` : ''}. It can no longer be edited.
            </p>
          ) : isScheduledState ? (
            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3 text-sm text-[var(--navy)]">
              {editing.status === 'sending' ? (
                <p className="font-semibold">Sending to families now. Reopen it from the list in a moment to see it as sent.</p>
              ) : editing.status === 'failed' ? (
                <>
                  <p className="font-semibold text-red-800">This scheduled send did not go out.</p>
                  <p className="mt-1 text-red-800">{editing.lastError || 'Something went wrong.'}</p>
                </>
              ) : (
                <p className="font-semibold">
                  Scheduled for {formatScheduledFor(editing.scheduledFor ?? '', timeZone)}. Families have not been emailed yet.
                </p>
              )}
              {editing.status !== 'sending' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btnPrimary} onClick={() => setConfirming(true)} disabled={busy || sendBlocked !== ''}>
                    <Send className="h-4 w-4" aria-hidden="true" /> {editing.status === 'failed' ? 'Try again now' : 'Send now'}
                  </button>
                  <button type="button" className={btnSecondary} onClick={startScheduling} disabled={busy}>
                    <CalendarClock className="h-4 w-4" aria-hidden="true" /> Reschedule
                  </button>
                  <button type="button" className={btnSecondary} onClick={() => void cancelScheduled()} disabled={busy}>
                    {editing.status === 'failed' ? 'Return to draft' : 'Cancel schedule'}
                  </button>
                </div>
              )}
              <p className="mt-2 text-xs text-[var(--slate)]">
                {sendBlocked ||
                  `This would reach about ${families(known?.count ?? 0)} today. Families are checked again when it is sent, so anyone who joins or leaves before then is included or left out.`}{' '}
                It is locked while scheduled. Cancel the schedule to edit it.
              </p>
            </div>
          ) : (
            <div className="rounded-[12px] border border-[var(--line)] bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2.5">
                <div ref={audienceMenuRef} className="relative min-w-0 grow sm:grow-0">
                  <button
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={audienceMenuOpen}
                    aria-controls={`${uid}-audience-menu`}
                    onClick={() => setAudienceMenuOpen((open) => !open)}
                    className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-2 text-left text-sm text-[var(--navy)] transition-colors hover:border-[#94A3B8] hover:bg-[var(--bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] sm:w-auto sm:max-w-md"
                  >
                    <Users className="h-4 w-4 shrink-0 text-[var(--slate)]" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{selectedAudienceSummary}</span>
                    <span className="shrink-0 rounded-full bg-[var(--emerald-tint)] px-2 py-0.5 text-xs font-semibold text-[#0E7F5C]">
                      {known ? `Reaches ~${known.count}` : audienceNow === null ? 'Checking reach…' : 'Reach unavailable'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--slate)] transition-transform ${audienceMenuOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {audienceMenuOpen && (
                    <div
                      id={`${uid}-audience-menu`}
                      aria-label="Target audience options"
                      className="absolute left-0 top-full z-20 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-[12px] border border-[var(--line)] bg-white p-2 shadow-lg"
                    >
                      <p className="px-2 pb-1.5 pt-1 text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Audience segments</p>
                      <div className="space-y-0.5">
                        {TARGET_AUDIENCE_OPTIONS.map((option) => {
                          const checked = targetAudiences.includes(option.key)
                          return (
                            <label
                              key={option.key}
                              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-[var(--bg-soft)]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleTargetAudience(option.key)}
                                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0E9E72] focus:ring-[var(--emerald)]"
                              />
                              <span className="font-medium text-[var(--navy)]">{option.label}</span>
                            </label>
                          )
                        })}
                      </div>

                      {audienceGroups.length > 0 && (
                        <div className="mt-2 border-t border-[var(--line)] pt-2">
                          <p className="px-2 pb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Custom groups</p>
                          <div className="space-y-0.5">
                            {audienceGroups.map((group) => (
                              <label
                                key={group.id}
                                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-[var(--bg-soft)]"
                              >
                                <input
                                  type="checkbox"
                                  checked={targetGroupIds.includes(group.id)}
                                  onChange={() => toggleTargetGroup(group.id)}
                                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0E9E72] focus:ring-[var(--emerald)]"
                                />
                                <span className="min-w-0 flex-1 truncate font-medium text-[var(--navy)]">{group.name}</span>
                                <span className="text-xs text-[var(--slate)]">{group.members.length}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      {programs.length > 0 && (
                        <div className="mt-2 border-t border-[var(--line)] pt-2">
                          <p className="px-2 pb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--slate)]">Programs</p>
                          <div className="space-y-1">
                            {programs.map((program) => {
                              const checked = targetProgramIds.includes(program.id)
                              const members = programMembers[program.id] || []
                              const selectedAddresses = selectedProgramMemberKeys[program.id] ?? getProgramAllAddresses(program.id)
                              const isPickerOpen = openProgramPickerId === program.id
                              return (
                                <div key={program.id} className="rounded-lg hover:bg-[var(--bg-soft)]">
                                  <div className="flex items-center gap-2 px-2 py-2">
                                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleTargetProgram(program.id)}
                                        className="h-4 w-4 rounded border-[#CBD5E1] text-[#0E9E72] focus:ring-[var(--emerald)]"
                                      />
                                      <span className="truncate font-medium text-[var(--navy)]">{program.name}</span>
                                    </label>
                                    {checked && (
                                      <button
                                        type="button"
                                        aria-expanded={isPickerOpen}
                                        onClick={() => setOpenProgramPickerId(isPickerOpen ? null : program.id)}
                                        className="shrink-0 rounded-md px-1.5 py-1 text-xs font-semibold text-[#0E7F5C] hover:bg-[var(--emerald-tint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
                                      >
                                        {isPickerOpen ? 'Done' : `${selectedAddresses.length}/${members.length} people`}
                                      </button>
                                    )}
                                  </div>

                                  {checked && isPickerOpen && (
                                    <div className="mx-2 mb-2 rounded-lg border border-[var(--line)] bg-white p-2">
                                      <div className="flex items-center justify-between gap-2 px-1 pb-1.5 text-xs">
                                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--navy)]">
                                          <Users className="h-3.5 w-3.5" aria-hidden="true" /> Specific people
                                        </span>
                                        {members.length > 0 && (
                                          <span className="flex gap-2">
                                            <button type="button" onClick={() => selectAllProgramMembers(program.id)} className="font-semibold text-[#0E7F5C] hover:underline">
                                              All
                                            </button>
                                            <button type="button" onClick={() => deselectAllProgramMembers(program.id)} className="font-semibold text-[var(--slate)] hover:underline">
                                              None
                                            </button>
                                          </span>
                                        )}
                                      </div>
                                      {loadingProgramMembers ? (
                                        <p className="px-1 py-2 text-xs text-[var(--slate)]">Loading people…</p>
                                      ) : members.length === 0 ? (
                                        <p className="px-1 py-2 text-xs text-[var(--slate)]">No active families found.</p>
                                      ) : (
                                        <div className="max-h-48 space-y-0.5 overflow-y-auto">
                                          {members.map((member) => (
                                            <label
                                              key={`${member.id}-${member.address}`}
                                              className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-xs hover:bg-[var(--bg-soft)]"
                                            >
                                              <input
                                                type="checkbox"
                                                checked={isProgramMemberSelected(program.id, member.address)}
                                                onChange={() => toggleProgramMemberAddress(program.id, member.address)}
                                                className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0E9E72] focus:ring-[var(--emerald)]"
                                              />
                                              <span className="min-w-0 flex-1 truncate font-semibold text-[var(--navy)]">
                                                {member.studentName}{member.familyName ? ` (${member.familyName})` : ''}
                                              </span>
                                              <span className="shrink-0 text-[var(--slate)]">{member.className}</span>
                                            </label>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className={btnOutline}
                  onClick={() => void sendTest()}
                  disabled={busy || dirty || !editing.id}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" /> Send me a test
                </button>
                {scheduleAvailable && (
                  <button type="button" className={btnOutline} onClick={startScheduling} disabled={busy || sendBlocked !== ''}>
                    <CalendarClock className="h-4 w-4" aria-hidden="true" /> Schedule send
                  </button>
                )}
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0E7F5C] bg-[#0E9E72] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#0E7F5C] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#0E7F5C] hover:shadow-[5px_5px_0_#0E7F5C] active:translate-x-0 active:translate-y-0 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none"
                  onClick={() => setConfirming(true)}
                  disabled={busy || sendBlocked !== ''}
                >
                  <Send className="h-4 w-4" aria-hidden="true" /> Send to families
                </button>
              </div>
              {(sendBlocked || known?.capped) && (
                <p className={`mt-2 text-xs ${sendBlocked ? 'text-[var(--slate)]' : 'text-amber-700'}`} aria-live="polite">
                  {sendBlocked || 'This broadcast reaches the first 200 matching families.'}
                </p>
              )}
            </div>
          )}

          {scheduling && editing.id && (
            <section aria-label="Schedule send" className={`${card} space-y-3`}>
              <h2 className="text-base font-bold text-[var(--navy)]">{editing.status === 'draft' ? 'Schedule send' : 'Reschedule'}</h2>
              <p className="text-sm text-[var(--slate)]">
                Pick when families should get it. Until then it stays private, so nobody sees it while you finish. Times are in {zoneLabel(timeZone)}.
              </p>
              {presetsNow.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {presetsNow.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={btnSecondary}
                      aria-pressed={schedDate === p.date && schedTime === p.time}
                      onClick={() => {
                        setSchedDate(p.date)
                        setSchedTime(p.time)
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-semibold text-[var(--navy)]">
                  Date
                  <input type="date" className={`${field} mt-1`} value={schedDate} min={today} onChange={(e) => setSchedDate(e.target.value)} />
                </label>
                <label className="text-sm font-semibold text-[var(--navy)]">
                  Time
                  <input type="time" className={`${field} mt-1`} value={schedTime} onChange={(e) => setSchedTime(e.target.value)} />
                </label>
              </div>
              <p className={`text-sm ${schedCheck && !schedCheck.ok ? 'text-red-700' : 'text-[var(--slate)]'}`} aria-live="polite">
                {schedCheck && !schedCheck.ok
                  ? schedCheck.error
                  : schedCheck?.ok
                    ? `It will go out ${formatScheduledFor(schedCheck.scheduledFor, timeZone)}, within about 15 minutes of that time. You can schedule up to ${MAX_SCHEDULE_DAYS} days ahead.`
                    : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} onClick={() => void submitSchedule()} disabled={busy || !schedCheck?.ok}>
                  {busy ? 'Scheduling...' : editing.status === 'draft' ? 'Schedule send' : 'Save new time'}
                </button>
                <button type="button" className={btnSecondary} onClick={() => setScheduling(false)} disabled={busy}>
                  Cancel
                </button>
              </div>
            </section>
          )}

          {editing.notes.length > 0 && (
            <ul className="list-disc space-y-1 rounded-[12px] border border-[var(--line)] bg-white py-3 pl-8 pr-4 text-sm text-[var(--slate)]">
              {editing.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}

          <article aria-label="Broadcast designer" className="mx-auto w-full max-w-2xl space-y-4 rounded-[16px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 sm:p-5">
            <header className="rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-5">
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-[var(--slate)]">
                {schoolName.trim() || 'Your school'} · {formatRange(editing.dateFrom, editing.dateTo)}
              </p>
              <InlineText
                label="Broadcast title"
                placeholder="Broadcast title"
                className="mt-1 text-2xl font-bold leading-tight text-[var(--navy)]"
                value={editing.title}
                max={MAX_TITLE_LENGTH}
                readOnly={readOnly}
                onChange={(title) => patch({ title })}
              />
              <div className="px-2">
                <Counter value={editing.title.length} max={MAX_TITLE_LENGTH} />
              </div>
            </header>

            {editing.sections.map((s, i) => (
              <section key={s.id} aria-label={`Section ${i + 1}`} className="rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-5">
                <InlineText
                  label={`Section ${i + 1} heading`}
                  placeholder="Section heading"
                  className="text-lg font-bold text-[var(--navy)]"
                  value={s.heading}
                  max={MAX_HEADING_LENGTH}
                  readOnly={readOnly}
                  onChange={(heading) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { heading }) })}
                />
                {s.imageUrl ? (
                  <figure className="mt-2 px-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.imageUrl} alt={s.imageCaption || s.heading || 'Broadcast photo'} className="max-h-80 w-full rounded-lg border border-[var(--line)] object-cover" />
                    <InlineText
                      label={`Section ${i + 1} photo caption`}
                      placeholder="Add a caption"
                      className="mt-1 text-xs italic text-[var(--slate)]"
                      value={s.imageCaption ?? ''}
                      max={MAX_IMAGE_CAPTION_LENGTH}
                      readOnly={readOnly}
                      onChange={(imageCaption) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { imageCaption }) })}
                    />
                  </figure>
                ) : null}
                {readOnly ? (
                  <div className="mt-2">
                    <RichContentRenderer content={s.body} />
                  </div>
                ) : editingRichId === s.id ? (
                  <div className="mt-2 rounded-lg border border-[var(--emerald)]/40 p-2 bg-slate-50/50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--line)]">
                      <span className="text-xs font-semibold text-[var(--navy)]">Rich Editor &amp; Embeds</span>
                      <button
                        type="button"
                        onClick={() => setEditingRichId(null)}
                        className="text-xs font-medium text-slate-600 hover:text-[var(--navy)] px-2 py-0.5 rounded border border-[var(--line)] bg-white"
                      >
                        Done
                      </button>
                    </div>
                    <RichContentEditor
                      value={s.body}
                      onChange={(body) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { body }) })}
                      maxLength={MAX_BODY_LENGTH}
                      minHeight="180px"
                      placeholder="Add formatted text, callouts, links, YouTube videos, or attachments..."
                    />
                  </div>
                ) : (
                  <div>
                    <InlineText
                      label={`Section ${i + 1} text`}
                      placeholder="Click to write..."
                      className="mt-1 text-sm leading-relaxed text-slate-700"
                      value={s.body}
                      max={MAX_BODY_LENGTH}
                      readOnly={readOnly}
                      onChange={(body) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { body }) })}
                    />
                    {s.body && /\[(?:attachment|embed|link-preview):|>\s*\[!|https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|loom\.com)/.test(s.body) && (
                      <div className="mt-2 pt-2 border-t border-dashed border-slate-200">
                        <div className="text-[11px] font-medium text-slate-400 mb-1">Preview of rich elements:</div>
                        <RichContentRenderer content={s.body} compact />
                      </div>
                    )}
                  </div>
                )}
                {s.body.length > MAX_BODY_LENGTH * 0.8 && (
                  <div className="px-2">
                    <Counter value={s.body.length} max={MAX_BODY_LENGTH} />
                  </div>
                )}
                {s.kind === 'cta' && (
                  <div className="mt-3 rounded-[12px] border border-[#10B981]/30 bg-[#ECFDF5]/60 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E9E72]">
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Call-to-action button
                      </span>
                      {s.button_text?.trim() && s.button_url?.trim() && (
                        <span className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[#0F172A] bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-[#0F172A]">
                          {s.button_text.trim()} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    {!readOnly && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-xs font-medium text-[var(--navy)]">
                          Button label
                          <input
                            type="text"
                            value={s.button_text ?? ''}
                            onChange={(e) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { button_text: e.target.value }) })}
                            placeholder="Apply for Summer Camp"
                            className={`${field} mt-1`}
                          />
                        </label>
                        <label className="block text-xs font-medium text-[var(--navy)]">
                          Button destination URL
                          <input
                            type="url"
                            value={s.button_url ?? ''}
                            onChange={(e) => patch({ sections: sectionOps.updateSection(editing.sections, s.id, { button_url: e.target.value }) })}
                            placeholder="https://..."
                            className={`${field} mt-1`}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
                {!readOnly && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line)] px-2 pt-3">
                    <button
                      type="button"
                      className={`${btnSecondary} !px-3 !py-1.5`}
                      onClick={() => setEditingRichId(editingRichId === s.id ? null : s.id)}
                    >
                      <PenLine className="h-4 w-4" aria-hidden="true" />
                      {editingRichId === s.id ? 'Close Rich Editor' : 'Rich Editor'}
                    </button>
                    <label className={`${btnSecondary} cursor-pointer !px-3 !py-1.5`}>
                      <ImagePlus className="h-4 w-4" aria-hidden="true" /> {s.imageUrl ? 'Replace photo' : 'Add photo'}
                      <input
                        type="file"
                        accept={IMAGE_TYPES.join(',')}
                        className="sr-only"
                        aria-label={`${s.imageUrl ? 'Replace' : 'Add'} photo for section ${i + 1}`}
                        onChange={(e) => {
                          void replacePhoto(s.id, e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {s.imageUrl && (
                      <button
                        type="button"
                        className={`${btnSecondary} !px-3 !py-1.5`}
                        onClick={() => patch({ sections: sectionOps.setSectionImage(editing.sections, s.id, undefined) })}
                      >
                        <X className="h-4 w-4" aria-hidden="true" /> Remove photo
                      </button>
                    )}
                    <span className="flex-1" />
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Move section ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() => patch({ sections: sectionOps.moveSection(editing.sections, s.id, -1) })}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Move section ${i + 1} down`}
                      disabled={i === editing.sections.length - 1}
                      onClick={() => patch({ sections: sectionOps.moveSection(editing.sections, s.id, 1) })}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Remove section ${i + 1}`}
                      onClick={() => patch({ sections: sectionOps.removeSection(editing.sections, s.id) })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </section>
            ))}

            {!readOnly && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnSecondary} disabled={editing.sections.length >= MAX_SECTIONS} onClick={() => addSection('note')}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Note
                </button>
                <button type="button" className={btnSecondary} disabled={editing.sections.length >= MAX_SECTIONS} onClick={() => addSection('photo')}>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" /> Photo Story
                </button>
                <button type="button" className={btnSecondary} disabled={editing.sections.length >= MAX_SECTIONS} onClick={() => addSection('announcement')}>
                  <Megaphone className="h-4 w-4" aria-hidden="true" /> Announcement
                </button>
                <button type="button" className={btnSecondary} disabled={editing.sections.length >= MAX_SECTIONS} onClick={() => addSection('cta')}>
                  <Link2 className="h-4 w-4" aria-hidden="true" /> Call-to-Action
                </button>
              </div>
            )}
            {editing.sections.length >= MAX_SECTIONS && !readOnly && (
              <p className="text-xs text-[var(--slate)]">A broadcast can have up to {MAX_SECTIONS} sections.</p>
            )}
          </article>

          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} onClick={() => void save()} disabled={busy}>
                {busy ? 'Saving...' : 'Save draft'}
              </button>
              {editing.id && (
                <button type="button" className={btnSecondary} onClick={() => void remove()} disabled={busy}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete draft
                </button>
              )}
            </div>
          )}

          <details className={card}>
            <summary className="cursor-pointer text-sm font-semibold text-[var(--navy)]">Plain-text version</summary>
            <pre
              aria-label="Broadcast preview"
              className="mt-2 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-soft)] p-4 font-sans text-sm leading-relaxed text-[var(--navy)]"
            >
              {renderNewsletterText({ title: editing.title, date_from: editing.dateFrom, date_to: editing.dateTo, sections: editing.sections })}
            </pre>
          </details>
        </section>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={`${uid}-confirm`}
        onClose={() => setConfirming(false)}
        className="w-[calc(100%-2rem)] max-w-md rounded-[12px] border border-slate-200 bg-white p-5 text-[#0F172A] shadow-lg backdrop:bg-slate-900/40"
      >
        {confirming && editing && known && (
          <div>
            <h2 id={`${uid}-confirm`} className="text-lg font-bold">
              {editing.classId ? `Send to families of ${audienceName}` : `Send to ${families(known.count)}`}
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="font-semibold">Audience</dt>
                <dd className="text-[var(--slate)]">
                  {editing.classId ? `${families(known.count)} of ${audienceName}` : `All families (${known.count})`}
                  {known.capped ? '. Only the first 200 families will receive it.' : ''}
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Subject</dt>
                <dd className="break-words text-[var(--slate)]">{`${schoolName.trim() || 'Your school'}: ${editing.title}`}</dd>
              </div>
            </dl>
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Sending cannot be undone. Families will be emailed and can read it in their portal straight away.{editing.status === 'scheduled' ? ' This replaces the schedule.' : ''}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button ref={cancelRef} type="button" className={btnSecondary} onClick={() => setConfirming(false)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className={btnPrimary} onClick={() => void sendToFamilies()} disabled={busy}>
                {busy ? 'Sending...' : `Yes, send to ${families(known.count)}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  )
}
