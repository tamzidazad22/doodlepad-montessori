'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ChevronLeft,
  BookOpen,
  TreePine,
  Backpack,
  Megaphone,
  Plus,
  Trash2,
  Save,
} from 'lucide-react'
import type { Program } from '@/lib/classes'

interface Props {
  schoolId: string
  schoolName: string
  programs: Program[]
}

type ContentTab = 'lessons' | 'activities' | 'materials' | 'bulletins'

interface WeeklyTheme {
  id: string
  week: string
  theme: string
  bigIdea: string
  inquiryQuestions: string[]
  reflectionNotes: string
}

interface Activity {
  id: string
  title: string
  type: 'station' | 'exploration' | 'circle' | 'custom'
  description: string
  day: string
}

interface MaterialItem {
  id: string
  name: string
  category: 'weather_gear' | 'field_tools' | 'science_supplies'
  required: boolean
}

interface Bulletin {
  id: string
  title: string
  body: string
  date: string
}

interface ContentState {
  themes: WeeklyTheme[]
  activities: Activity[]
  materials: MaterialItem[]
  bulletins: Bulletin[]
}

const SEED_THEMES: WeeklyTheme[] = [
  {
    id: 'theme-1',
    week: 'Week of Jan 6',
    theme: 'Winter Woodland Ecology',
    bigIdea: 'Forest ecosystems adapt and persist through winter dormancy and survival strategies.',
    inquiryQuestions: [
      'How do trees survive without their leaves?',
      'What animals are active in Indiana woods during winter?',
      'How does snow insulate the forest floor?',
    ],
    reflectionNotes: 'Observe bark textures and lichen growth on fallen logs. Connect to seasonal cycles.',
  },
  {
    id: 'theme-2',
    week: 'Week of Jan 13',
    theme: 'Animal Tracking & Sign',
    bigIdea: 'Every creature leaves a story in the landscape if we learn to read the signs.',
    inquiryQuestions: [
      'What tracks can we find after fresh snow?',
      'How do predators and prey move differently?',
      'What does scat tell us about an animal\'s diet?',
    ],
    reflectionNotes: 'Bring plaster-casting supplies for track molds. Encourage nature journaling of findings.',
  },
  {
    id: 'theme-3',
    week: 'Week of Jan 20',
    theme: 'Native Seeds & Winter Botany',
    bigIdea: 'Seeds carry the memory of the growing season and the promise of spring renewal.',
    inquiryQuestions: [
      'Which native plants leave seed heads standing through winter?',
      'How do seeds disperse without wind or pollinators?',
      'What role do native grasses play in prairie restoration?',
    ],
    reflectionNotes: 'Collect seed samples for identification. Discuss Giving Gardens seed-saving partnerships.',
  },
]

const SEED_ACTIVITIES: Activity[] = [
  { id: 'act-1', title: 'Morning Forest Circle', type: 'circle', description: 'Gratitude circle under the canopy. Weather check, intention setting, nature poem reading.', day: 'Monday' },
  { id: 'act-2', title: 'Bark Rubbing Station', type: 'station', description: 'Identify 5 native Indiana tree species through bark texture rubbings and field guide matching.', day: 'Monday' },
  { id: 'act-3', title: 'Creek Exploration Walk', type: 'exploration', description: 'Follow the creek trail to observe ice formations, water flow patterns, and invertebrate habitats.', day: 'Tuesday' },
  { id: 'act-4', title: 'Bird Feeder Engineering', type: 'station', description: 'Design and build pine cone bird feeders using suet and native seed mixes for winter bird support.', day: 'Wednesday' },
  { id: 'act-5', title: 'Soil & Decomposition Lab', type: 'station', description: 'Dig soil cores to examine frozen vs. unfrozen layers, decomposition stages, and fungi networks.', day: 'Thursday' },
  { id: 'act-6', title: 'Nature Journal Reflection', type: 'circle', description: 'Guided sketching and journaling of weekly observations. Share discoveries with cohort.', day: 'Friday' },
]

const SEED_MATERIALS: MaterialItem[] = [
  { id: 'mat-1', name: 'Waterproof snow boots', category: 'weather_gear', required: true },
  { id: 'mat-2', name: 'Insulated winter coat', category: 'weather_gear', required: true },
  { id: 'mat-3', name: 'Wool or fleece base layers', category: 'weather_gear', required: true },
  { id: 'mat-4', name: 'Waterproof mittens', category: 'weather_gear', required: true },
  { id: 'mat-5', name: 'Hand lenses (10x magnification)', category: 'field_tools', required: true },
  { id: 'mat-6', name: 'Field notebooks & graphite pencils', category: 'field_tools', required: true },
  { id: 'mat-7', name: 'Plaster of Paris (track casting)', category: 'field_tools', required: false },
  { id: 'mat-8', name: 'Collecting bags and specimen jars', category: 'science_supplies', required: true },
  { id: 'mat-9', name: 'Soil core sampler', category: 'science_supplies', required: false },
  { id: 'mat-10', name: 'Indiana Tree & Bird Field Guides', category: 'science_supplies', required: true },
]

const SEED_BULLETINS: Bulletin[] = [
  {
    id: 'bul-1',
    title: 'Winter Session Kickoff — Farm & Forest Cohort',
    body: 'Welcome back, families! This term our Farm & Forest learners will explore winter woodland ecology, animal tracking, and native seed botany. Please ensure your child has full cold-weather gear by Monday. Trail conditions permitting, we will be outdoors for 80% of each session.',
    date: '2027-01-06',
  },
  {
    id: 'bul-2',
    title: 'DEKKO Foundation Visit — January 15',
    body: 'Our grant partners from the DEKKO Foundation will visit campus on January 15 to observe outdoor programming. Families are welcome to join for the morning circle. This visit supports our continued funding for nature-based education in Northeast Indiana.',
    date: '2027-01-10',
  },
]

const CATEGORY_LABELS: Record<string, string> = {
  weather_gear: 'Weather Gear',
  field_tools: 'Field Tools',
  science_supplies: 'Science Supplies',
}

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  station: 'Hands-on Station',
  exploration: 'Forest Exploration',
  circle: 'Morning Circle',
  custom: 'Custom',
}

const TAB_CONFIG: Array<{ key: ContentTab; label: string; icon: typeof BookOpen }> = [
  { key: 'lessons', label: 'Lessons & Weekly Themes', icon: BookOpen },
  { key: 'activities', label: 'Outdoor Activities', icon: TreePine },
  { key: 'materials', label: 'Class Materials & Gear', icon: Backpack },
  { key: 'bulletins', label: 'Cohort Bulletins', icon: Megaphone },
]

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function storageKey(programId: string, cohortId: string) {
  return `doodlepad-content-${programId}-${cohortId}`
}

function loadContent(programId: string, cohortId: string): ContentState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(storageKey(programId, cohortId))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveContent(programId: string, cohortId: string, state: ContentState) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(storageKey(programId, cohortId), JSON.stringify(state))
  } catch {}
}

export default function ProgramsContentClient({ schoolName, programs }: Props) {
  const searchParams = useSearchParams()
  const initialProgramId = searchParams.get('program') || programs[0]?.id || ''
  const initialCohortId = searchParams.get('cohort') || ''

  const [selectedProgramId, setSelectedProgramId] = useState(initialProgramId)
  const [selectedCohortId, setSelectedCohortId] = useState(initialCohortId)
  const [activeTab, setActiveTab] = useState<ContentTab>('lessons')
  const [saved, setSaved] = useState(false)

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || programs[0],
    [programs, selectedProgramId],
  )

  const seedState = useCallback((): ContentState => ({
    themes: [...SEED_THEMES],
    activities: [...SEED_ACTIVITIES],
    materials: [...SEED_MATERIALS],
    bulletins: [...SEED_BULLETINS],
  }), [])

  const [content, setContent] = useState<ContentState>(seedState)

  useEffect(() => {
    if (!selectedProgramId) return
    const loaded = loadContent(selectedProgramId, selectedCohortId)
    setContent(loaded || seedState())
  }, [selectedProgramId, selectedCohortId, seedState])

  const handleSave = () => {
    saveContent(selectedProgramId, selectedCohortId, content)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const addTheme = () => {
    setContent((prev) => ({
      ...prev,
      themes: [
        ...prev.themes,
        { id: makeId('theme'), week: '', theme: '', bigIdea: '', inquiryQuestions: [''], reflectionNotes: '' },
      ],
    }))
  }

  const removeTheme = (id: string) => {
    setContent((prev) => ({ ...prev, themes: prev.themes.filter((t) => t.id !== id) }))
  }

  const updateTheme = (id: string, patch: Partial<WeeklyTheme>) => {
    setContent((prev) => ({
      ...prev,
      themes: prev.themes.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }))
  }

  const addActivity = () => {
    setContent((prev) => ({
      ...prev,
      activities: [
        ...prev.activities,
        { id: makeId('act'), title: '', type: 'custom', description: '', day: 'Monday' },
      ],
    }))
  }

  const removeActivity = (id: string) => {
    setContent((prev) => ({ ...prev, activities: prev.activities.filter((a) => a.id !== id) }))
  }

  const updateActivity = (id: string, patch: Partial<Activity>) => {
    setContent((prev) => ({
      ...prev,
      activities: prev.activities.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }))
  }

  const addMaterial = () => {
    setContent((prev) => ({
      ...prev,
      materials: [
        ...prev.materials,
        { id: makeId('mat'), name: '', category: 'field_tools', required: false },
      ],
    }))
  }

  const removeMaterial = (id: string) => {
    setContent((prev) => ({ ...prev, materials: prev.materials.filter((m) => m.id !== id) }))
  }

  const updateMaterial = (id: string, patch: Partial<MaterialItem>) => {
    setContent((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }))
  }

  const addBulletin = () => {
    setContent((prev) => ({
      ...prev,
      bulletins: [
        ...prev.bulletins,
        { id: makeId('bul'), title: '', body: '', date: new Date().toISOString().slice(0, 10) },
      ],
    }))
  }

  const removeBulletin = (id: string) => {
    setContent((prev) => ({ ...prev, bulletins: prev.bulletins.filter((b) => b.id !== id) }))
  }

  const updateBulletin = (id: string, patch: Partial<Bulletin>) => {
    setContent((prev) => ({
      ...prev,
      bulletins: prev.bulletins.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }))
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/programs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-[var(--navy)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Campus programs
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">Content Studio</h1>
          <p className="max-w-2xl text-sm text-[var(--slate)]">
            Manage curriculum content, outdoor activities, gear checklists, and cohort bulletins for {schoolName}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-2 rounded-[7px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)]"
        >
          <Save className="h-4 w-4" />
          {saved ? 'Saved!' : 'Save Changes'}
        </button>
      </header>

      {/* Program & Cohort Selectors */}
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--navy)]">Program</label>
          <select
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--navy)] shadow-sm outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--navy)]">Cohort</label>
          <input
            type="text"
            value={selectedCohortId}
            onChange={(e) => setSelectedCohortId(e.target.value)}
            placeholder="All cohorts"
            className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] shadow-sm outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
          />
        </div>
        {selectedProgram && (
          <p className="text-xs text-slate-500">
            Viewing content for <strong className="text-[var(--navy)]">{selectedProgram.name}</strong>
            {selectedCohortId ? ` · Cohort ${selectedCohortId.slice(0, 8)}` : ' · All cohorts'}
          </p>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[var(--line)]">
        {TAB_CONFIG.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === key
                ? 'border-[var(--navy)] text-[var(--navy)]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Lessons & Weekly Themes Tab */}
      {activeTab === 'lessons' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--navy)]">Weekly Themes ({content.themes.length})</h2>
            <button type="button" onClick={addTheme} className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--navy-hover)]">
              <Plus className="h-3.5 w-3.5" /> Add Theme
            </button>
          </div>
          {content.themes.map((theme) => (
            <div key={theme.id} className="rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 grid gap-3 sm:grid-cols-2">
                  <input value={theme.week} onChange={(e) => updateTheme(theme.id, { week: e.target.value })} placeholder="Week of..." className="rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
                  <input value={theme.theme} onChange={(e) => updateTheme(theme.id, { theme: e.target.value })} placeholder="Theme title" className="rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--navy)] outline-none focus:border-emerald-500" />
                </div>
                <button type="button" onClick={() => removeTheme(theme.id)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Big Idea</label>
                <textarea value={theme.bigIdea} onChange={(e) => updateTheme(theme.id, { bigIdea: e.target.value })} rows={2} className="w-full rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Inquiry Questions</label>
                {theme.inquiryQuestions.map((q, qi) => (
                  <input key={qi} value={q} onChange={(e) => {
                    const updated = [...theme.inquiryQuestions]
                    updated[qi] = e.target.value
                    updateTheme(theme.id, { inquiryQuestions: updated })
                  }} placeholder={`Question ${qi + 1}`} className="mb-1.5 w-full rounded-[7px] border border-[var(--line)] px-3 py-1.5 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
                ))}
                <button type="button" onClick={() => updateTheme(theme.id, { inquiryQuestions: [...theme.inquiryQuestions, ''] })} className="text-xs font-medium text-slate-500 hover:text-[var(--navy)]">+ Add question</button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Reflection Notes</label>
                <textarea value={theme.reflectionNotes} onChange={(e) => updateTheme(theme.id, { reflectionNotes: e.target.value })} rows={2} className="w-full rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Outdoor Activities Tab */}
      {activeTab === 'activities' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--navy)]">Activities ({content.activities.length})</h2>
            <button type="button" onClick={addActivity} className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--navy-hover)]">
              <Plus className="h-3.5 w-3.5" /> Add Activity
            </button>
          </div>
          <div className="divide-y divide-slate-100 rounded-[13px] border border-[var(--line)] bg-white overflow-hidden shadow-sm">
            {content.activities.map((act) => (
              <div key={act.id} className="flex items-start gap-3 p-4">
                <div className="flex-1 grid gap-2 sm:grid-cols-3">
                  <input value={act.title} onChange={(e) => updateActivity(act.id, { title: e.target.value })} placeholder="Activity title" className="rounded-[7px] border border-[var(--line)] px-3 py-1.5 text-sm font-semibold text-[var(--navy)] outline-none focus:border-emerald-500" />
                  <select value={act.type} onChange={(e) => updateActivity(act.id, { type: e.target.value as Activity['type'] })} className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-sm text-[var(--navy)] outline-none focus:border-emerald-500">
                    {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <select value={act.day} onChange={(e) => updateActivity(act.id, { day: e.target.value })} className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-sm text-[var(--navy)] outline-none focus:border-emerald-500">
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <textarea value={act.description} onChange={(e) => updateActivity(act.id, { description: e.target.value })} rows={2} placeholder="Description" className="sm:col-span-3 rounded-[7px] border border-[var(--line)] px-3 py-1.5 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
                </div>
                <button type="button" onClick={() => removeActivity(act.id)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Class Materials & Gear Tab */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--navy)]">Materials & Gear ({content.materials.length})</h2>
            <button type="button" onClick={addMaterial} className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--navy-hover)]">
              <Plus className="h-3.5 w-3.5" /> Add Item
            </button>
          </div>
          {(['weather_gear', 'field_tools', 'science_supplies'] as const).map((cat) => {
            const items = content.materials.filter((m) => m.category === cat)
            if (items.length === 0) return null
            return (
              <div key={cat} className="rounded-[13px] border border-[var(--line)] bg-white shadow-sm overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">{CATEGORY_LABELS[cat]}</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 px-5 py-2.5">
                      <input type="checkbox" checked={item.required} onChange={(e) => updateMaterial(item.id, { required: e.target.checked })} className="rounded border-slate-300" />
                      <input value={item.name} onChange={(e) => updateMaterial(item.id, { name: e.target.value })} className="flex-1 bg-transparent text-sm text-[var(--navy)] outline-none" placeholder="Item name" />
                      <select value={item.category} onChange={(e) => updateMaterial(item.id, { category: e.target.value as MaterialItem['category'] })} className="rounded-[7px] border border-[var(--line)] bg-white px-2 py-1 text-xs text-[var(--navy)]">
                        {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">{item.required ? 'Required' : 'Optional'}</span>
                      <button type="button" onClick={() => removeMaterial(item.id)} className="rounded-md p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Cohort Bulletins Tab */}
      {activeTab === 'bulletins' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--navy)]">Cohort Bulletins ({content.bulletins.length})</h2>
            <button type="button" onClick={addBulletin} className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--navy)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--navy-hover)]">
              <Plus className="h-3.5 w-3.5" /> Add Bulletin
            </button>
          </div>
          {content.bulletins.map((bul) => (
            <div key={bul.id} className="rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <input value={bul.title} onChange={(e) => updateBulletin(bul.id, { title: e.target.value })} placeholder="Bulletin title" className="rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--navy)] outline-none focus:border-emerald-500" />
                  <input type="date" value={bul.date} onChange={(e) => updateBulletin(bul.id, { date: e.target.value })} className="rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
                </div>
                <button type="button" onClick={() => removeBulletin(bul.id)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea value={bul.body} onChange={(e) => updateBulletin(bul.id, { body: e.target.value })} rows={4} placeholder="Bulletin content..." className="w-full rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
