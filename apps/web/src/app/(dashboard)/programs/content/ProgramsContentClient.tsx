'use client'

import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ChevronLeft,
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { Program, SchoolClass } from '@/lib/classes'

type BlockTab = 'lessons' | 'activities' | 'materials' | 'bulletin'

export interface TeacherOption {
  id: string
  name: string
  email: string
  status: string
}

interface Props {
  schoolId: string
  schoolName: string
  programs: Program[]
  initialClasses: SchoolClass[]
  teachers: TeacherOption[]
  isTeacher?: boolean
}

export interface BlockActivity {
  id: string
  title: string
  type: 'station' | 'circle' | 'exploration' | 'custom'
  description: string
}

export interface BlockMaterial {
  id: string
  name: string
  required: boolean
}

export interface BlockBulletin {
  title: string
  date: string
  body: string
}

export interface LearningBlock {
  id: string
  title: string
  scheduleDate: string
  coreLessons: string
  focusNotes: string
  activities: BlockActivity[]
  materials: BlockMaterial[]
  bulletin: BlockBulletin
}

export const SEED_LEARNING_BLOCKS: LearningBlock[] = [
  {
    id: 'block-1-woodland',
    title: 'Winter Woodland Ecology',
    scheduleDate: 'Mon & Wed · 9:00 AM – 1:30 PM · Basecamp & Creek',
    coreLessons:
      'Forest ecosystems adapt and persist through winter dormancy and survival strategies. Bark textures, lichen growth, and snow insulation on the forest floor.',
    focusNotes:
      'Inquiry: How do trees survive without their leaves? What animals remain active in Indiana woods during freezing temperatures?',
    activities: [
      {
        id: 'act-1-1',
        title: 'Morning Forest Circle & Weather Intention',
        type: 'circle',
        description:
          'Gratitude circle under the canopy. Weather check, intention setting, and nature poem reading.',
      },
      {
        id: 'act-1-2',
        title: 'Bark Rubbing & Tree Identification Station',
        type: 'station',
        description:
          'Identify 5 native Indiana tree species through bark texture rubbings and field guide matching.',
      },
      {
        id: 'act-1-3',
        title: 'Creek Trail Exploration Walk',
        type: 'exploration',
        description:
          'Follow the creek trail to observe ice formations, water flow patterns, and invertebrate wintering.',
      },
    ],
    materials: [
      { id: 'mat-1-1', name: 'Waterproof snow boots & wool base layers', required: true },
      { id: 'mat-1-2', name: 'Hand lenses (10x magnification)', required: true },
      { id: 'mat-1-3', name: 'Field notebooks & graphite pencils', required: true },
      { id: 'mat-1-4', name: 'Indiana Tree & Bird Field Guides', required: true },
      { id: 'mat-1-5', name: 'Plaster of Paris (track casting)', required: false },
    ],
    bulletin: {
      title: 'Winter Session Kickoff — Farm & Forest Cohort',
      date: '2027-01-06',
      body: 'Welcome back, families! This term our Farm & Forest learners will explore winter woodland ecology. Please ensure your child has full cold-weather gear by Monday. Trail conditions permitting, we will be outdoors for 80% of each session.',
    },
  },
  {
    id: 'block-2-tracking',
    title: 'Animal Tracking & Sign',
    scheduleDate: 'Mon & Wed · 9:00 AM – 1:30 PM · Ridge Line & Wetland',
    coreLessons:
      'Every creature leaves a story in the landscape. Distinguishing predator vs prey gaits, stride patterns, scat analysis, and plaster track casting in snow and mud.',
    focusNotes:
      'Inquiry: What tracks can we find after fresh snowfall? How does bounding movement differ from walking or trotting?',
    activities: [
      {
        id: 'act-2-1',
        title: 'Canopy Observation & Track Alert Circle',
        type: 'circle',
        description:
          'Identify bird calls, alarm chirps, and ground signs before departing for field tracking.',
      },
      {
        id: 'act-2-2',
        title: 'Mud & Snow Tracking Transect',
        type: 'exploration',
        description:
          'Map animal paths across the tree line; measure stride lengths and identify deer, fox, and rabbit tracks.',
      },
      {
        id: 'act-2-3',
        title: 'Plaster of Paris Track Casting Station',
        type: 'station',
        description:
          'Mix plaster in the field and pour molds over clear mammal tracks to preserve specimen prints.',
      },
    ],
    materials: [
      { id: 'mat-2-1', name: 'Insulated waterproof boots & gloves', required: true },
      { id: 'mat-2-2', name: 'Plaster of Paris & mixing bowls', required: true },
      { id: 'mat-2-3', name: 'Tracking rulers & specimen tags', required: true },
      { id: 'mat-2-4', name: 'Animal Track Pocket ID Cards', required: false },
    ],
    bulletin: {
      title: 'DEKKO Foundation Visit & Tracking Day',
      date: '2027-01-13',
      body: 'Our grant partners from the DEKKO Foundation will visit campus on January 15 to observe our outdoor tracking and nature journaling sessions. Families are welcome to join our opening circle.',
    },
  },
  {
    id: 'block-3-botany',
    title: 'Native Seeds & Winter Botany',
    scheduleDate: 'Mon & Wed · 9:00 AM – 1:30 PM · Prairie Garden & Nursery',
    coreLessons:
      'Seeds carry the memory of the growing season and the promise of spring renewal. Winter seed dispersal, native prairie grasses, and cold stratification biology.',
    focusNotes:
      'Inquiry: Which native plants keep standing seed heads? How do seed burs cling to fur and clothing to travel?',
    activities: [
      {
        id: 'act-3-1',
        title: 'Seed Harvest & Dispersal Exploration',
        type: 'exploration',
        description:
          'Collect seed heads from milkweed, coneflower, and switchgrass along the prairie edge.',
      },
      {
        id: 'act-3-2',
        title: 'Seed Dissection & Microscopic Examination',
        type: 'station',
        description:
          'Dissect milkweed pods and thistle heads under hand lenses to examine seed parachutes and protective coatings.',
      },
      {
        id: 'act-3-3',
        title: 'Pinecone Bird Feeder Engineering',
        type: 'station',
        description:
          'Construct suet and native seed feeders to support winter birds and study consumption patterns.',
      },
    ],
    materials: [
      { id: 'mat-3-1', name: 'Seed collection envelopes & jars', required: true },
      { id: 'mat-3-2', name: 'Dissecting tweezers & hand lenses', required: true },
      { id: 'mat-3-3', name: 'Pinecones, natural twine & suet/seed', required: true },
      { id: 'mat-3-4', name: 'Waterproof garden gloves', required: false },
    ],
    bulletin: {
      title: 'Prairie Restoration Seed Harvest Update',
      date: '2027-01-20',
      body: 'Learners collected over 12 native seed varieties this week for spring germination. We will share seed packets with families during our upcoming campus stewardship morning.',
    },
  },
]

const ACTIVITY_TYPE_LABELS: Record<BlockActivity['type'], string> = {
  station: 'Hands-on Station',
  circle: 'Morning Circle',
  exploration: 'Field Exploration',
  custom: 'Custom Session',
}

export default function ProgramsContentClient({
  schoolName,
  programs,
  initialClasses,
  teachers,
  isTeacher = false,
}: Props) {
  const searchParams = useSearchParams()
  const initialProgramId = searchParams.get('program') || programs[0]?.id || ''

  const [selectedProgramId, setSelectedProgramId] = useState(initialProgramId)
  const [selectedCohortId, setSelectedCohortId] = useState('')
  const [saved, setSaved] = useState(false)
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({
    'block-1-woodland': true,
  })
  const [activeBlockTabs, setActiveBlockTabs] = useState<Record<string, BlockTab>>({})

  // Selected program
  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) || programs[0],
    [programs, selectedProgramId],
  )

  // Filter cohorts matching selectedProgramId; if none match, show all school classes
  const matchingCohorts = useMemo(() => {
    const scoped = initialClasses.filter((c) => c.program_id === selectedProgramId)
    return scoped.length > 0 ? scoped : initialClasses
  }, [initialClasses, selectedProgramId])

  // Ensure selectedCohortId is valid
  useEffect(() => {
    if (matchingCohorts.length > 0) {
      if (!selectedCohortId || !matchingCohorts.some((c) => c.id === selectedCohortId)) {
        setSelectedCohortId(matchingCohorts[0].id)
      }
    } else {
      setSelectedCohortId('')
    }
  }, [matchingCohorts, selectedCohortId])

  // The active cohort record
  const selectedCohort = useMemo(
    () => matchingCohorts.find((c) => c.id === selectedCohortId) || matchingCohorts[0] || null,
    [matchingCohorts, selectedCohortId],
  )

  // Derived Cohort Schedule & Details
  const cohortSchedule = useMemo(() => {
    if (!selectedCohort) return 'Mon & Wed · 9:00 AM – 1:30 PM · Outdoor Basecamp'
    if (selectedCohort.grade_notes) return selectedCohort.grade_notes
    if (Array.isArray(selectedCohort.custom_subjects) && selectedCohort.custom_subjects.length > 0) {
      return selectedCohort.custom_subjects.join(' · ')
    }
    if (selectedCohort.grouping) return `${selectedCohort.grouping} · 9:00 AM – 1:30 PM`
    return 'Mon & Wed · 9:00 AM – 1:30 PM · Outdoor Basecamp'
  }, [selectedCohort])

  const assignedGuides = useMemo(() => {
    if (!selectedCohort || !selectedCohort.guide_ids || selectedCohort.guide_ids.length === 0) {
      return teachers.length > 0 ? [teachers[0].name] : ['Lead Nature Guide']
    }
    const matched = teachers.filter((t) => selectedCohort.guide_ids?.includes(t.id))
    return matched.length > 0 ? matched.map((t) => t.name) : ['Lead Nature Guide']
  }, [selectedCohort, teachers])

  const enrolledCount = selectedCohort?.student_ids?.length ?? 0

  // LocalStorage persistence key for Learning Blocks
  const storageKey = `doodlepad-cohort-blocks-${selectedCohortId || 'default'}`

  const [blocks, setBlocks] = useState<LearningBlock[]>(SEED_LEARNING_BLOCKS)

  // Load from localStorage whenever selectedCohortId changes
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBlocks(parsed)
          return
        }
      }
    } catch {}
    setBlocks(SEED_LEARNING_BLOCKS)
  }, [storageKey])

  const handleSave = () => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(blocks))
      } catch {}
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const toggleExpand = (id: string) => {
    setExpandedBlocks((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  // Block CRUD
  const addBlock = () => {
    const newId = `block-${Date.now()}`
    const newBlock: LearningBlock = {
      id: newId,
      title: 'New Learning Block',
      scheduleDate: cohortSchedule,
      coreLessons: 'Core inquiry concepts and learning objectives for this session.',
      focusNotes: 'Inquiry questions and guiding observations for educators.',
      activities: [
        {
          id: `act-${Date.now()}-1`,
          title: 'Opening Morning Circle',
          type: 'circle',
          description: 'Intention setting, weather check, and community grounding.',
        },
        {
          id: `act-${Date.now()}-2`,
          title: 'Hands-on Exploration Station',
          type: 'station',
          description: 'Core hands-on activities, materials manipulation, and discovery.',
        },
      ],
      materials: [
        {
          id: `mat-${Date.now()}-1`,
          name: 'Field journal & pencils',
          required: true,
        },
      ],
      bulletin: {
        title: 'Family Session Briefing',
        date: new Date().toISOString().slice(0, 10),
        body: 'Weekly cohort briefing for families regarding gear, weather, and schedule updates.',
      },
    }
    setBlocks((prev) => [newBlock, ...prev])
    setExpandedBlocks((prev) => ({ ...prev, [newId]: true }))
  }

  const updateBlock = (blockId: string, patch: Partial<LearningBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)))
  }

  const removeBlock = (blockId: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId))
  }

  // Activity CRUD within a Block
  const addActivity = (blockId: string) => {
    const newAct: BlockActivity = {
      id: `act-${Date.now()}`,
      title: '',
      type: 'station',
      description: '',
    }
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, activities: [...b.activities, newAct] } : b)),
    )
  }

  const updateActivity = (blockId: string, actId: string, patch: Partial<BlockActivity>) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId
          ? {
              ...b,
              activities: b.activities.map((a) => (a.id === actId ? { ...a, ...patch } : a)),
            }
          : b,
      ),
    )
  }

  const removeActivity = (blockId: string, actId: string) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId
          ? { ...b, activities: b.activities.filter((a) => a.id !== actId) }
          : b,
      ),
    )
  }

  // Material CRUD within a Block
  const addMaterial = (blockId: string) => {
    const newMat: BlockMaterial = {
      id: `mat-${Date.now()}`,
      name: '',
      required: true,
    }
    setBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, materials: [...b.materials, newMat] } : b)),
    )
  }

  const updateMaterial = (blockId: string, matId: string, patch: Partial<BlockMaterial>) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId
          ? {
              ...b,
              materials: b.materials.map((m) => (m.id === matId ? { ...m, ...patch } : m)),
            }
          : b,
      ),
    )
  }

  const removeMaterial = (blockId: string, matId: string) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId ? { ...b, materials: b.materials.filter((m) => m.id !== matId) } : b,
      ),
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-12 font-[var(--font-jakarta)]">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {isTeacher ? (
            <Link
              href="/teacher-home"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Teacher Hub
            </Link>
          ) : (
            <Link
              href="/programs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0F172A]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Campus programs
            </Link>
          )}
          <span className="text-slate-300">/</span>
          <h1 className="text-lg font-bold text-[#0F172A]">Cohort Content</h1>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className={`inline-flex items-center gap-1.5 rounded-[6px] border border-[#0F172A] px-3 py-1.5 text-xs font-semibold transition-all ${
            saved
              ? 'bg-[#10B981] text-white border-[#10B981]'
              : 'bg-[#0F172A] text-white hover:bg-slate-800'
          }`}
        >
          {saved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
          {saved ? 'Saved' : 'Save'}
        </button>
      </header>

      {/* Top Bar: Selector + Add Block */}
      <div className="flex items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-white p-2.5">
        <div className="flex items-center gap-2">
          <select
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            className="rounded-[5px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] outline-none transition focus:border-slate-400 focus:bg-white"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={selectedCohortId}
            onChange={(e) => setSelectedCohortId(e.target.value)}
            className="rounded-[5px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] outline-none transition focus:border-slate-400 focus:bg-white"
          >
            {matchingCohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={addBlock}
          className="inline-flex items-center gap-1 rounded-[5px] bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add block
        </button>
      </div>

      {/* Blocks List */}
      <div className="space-y-3">
        {blocks.map((block, index) => {
          const isExpanded = expandedBlocks[block.id] ?? true
          const activeTab = activeBlockTabs[block.id] || 'lessons'

          return (
            <div
              key={block.id}
              className="overflow-hidden rounded-[8px] border border-slate-200 bg-white"
            >
              {/* Block Header */}
              <div className="flex items-center justify-between gap-3 bg-slate-50 px-3.5 py-2">
                <div className="flex flex-1 items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">{index + 1}</span>
                  <input
                    value={block.title}
                    onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                    placeholder="Block title..."
                    className="flex-1 bg-transparent text-xs font-bold text-[#0F172A] outline-none"
                  />
                  <input
                    value={block.scheduleDate}
                    onChange={(e) => updateBlock(block.id, { scheduleDate: e.target.value })}
                    placeholder="Schedule / date..."
                    className="hidden sm:block bg-transparent text-xs text-slate-500 outline-none w-44"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleExpand(block.id)}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(block.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div>
                  {/* Clean Minimal Sub-Tabs */}
                  <div className="flex items-center border-b border-slate-100 px-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveBlockTabs((prev) => ({ ...prev, [block.id]: 'lessons' }))}
                      className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                        activeTab === 'lessons'
                          ? 'border-[#0F172A] text-[#0F172A] font-semibold'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      Lessons
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveBlockTabs((prev) => ({ ...prev, [block.id]: 'activities' }))}
                      className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                        activeTab === 'activities'
                          ? 'border-[#0F172A] text-[#0F172A] font-semibold'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      Activities ({block.activities.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveBlockTabs((prev) => ({ ...prev, [block.id]: 'materials' }))}
                      className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                        activeTab === 'materials'
                          ? 'border-[#0F172A] text-[#0F172A] font-semibold'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      Materials ({block.materials.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveBlockTabs((prev) => ({ ...prev, [block.id]: 'bulletin' }))}
                      className={`border-b-2 px-3 py-2 font-medium transition-colors ${
                        activeTab === 'bulletin'
                          ? 'border-[#0F172A] text-[#0F172A] font-semibold'
                          : 'border-transparent text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      Bulletin
                    </button>
                  </div>

                  {/* Tab Body */}
                  {activeTab === 'lessons' && (
                    <div className="grid gap-3 p-3.5 sm:grid-cols-2">
                      <textarea
                        value={block.coreLessons}
                        onChange={(e) => updateBlock(block.id, { coreLessons: e.target.value })}
                        rows={3}
                        placeholder="Core lessons..."
                        className="w-full rounded-[5px] border border-slate-200 p-2.5 text-xs text-[#0F172A] outline-none focus:border-slate-400"
                      />
                      <textarea
                        value={block.focusNotes}
                        onChange={(e) => updateBlock(block.id, { focusNotes: e.target.value })}
                        rows={3}
                        placeholder="Inquiry questions..."
                        className="w-full rounded-[5px] border border-slate-200 p-2.5 text-xs text-[#0F172A] outline-none focus:border-slate-400"
                      />
                    </div>
                  )}

                  {activeTab === 'activities' && (
                    <div className="space-y-2 p-3.5">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => addActivity(block.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#0F172A]"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add activity
                        </button>
                      </div>
                      {block.activities.map((act) => (
                        <div
                          key={act.id}
                          className="flex flex-col gap-2 rounded-[5px] border border-slate-100 bg-slate-50/50 p-2 sm:flex-row sm:items-start"
                        >
                          <div className="flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                value={act.title}
                                onChange={(e) =>
                                  updateActivity(block.id, act.id, { title: e.target.value })
                                }
                                placeholder="Activity title..."
                                className="flex-1 min-w-[140px] rounded-[4px] border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#0F172A] outline-none focus:border-slate-400"
                              />
                              <select
                                value={act.type}
                                onChange={(e) =>
                                  updateActivity(block.id, act.id, {
                                    type: e.target.value as BlockActivity['type'],
                                  })
                                }
                                className="rounded-[4px] border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#0F172A] outline-none focus:border-slate-400"
                              >
                                {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <textarea
                              value={act.description}
                              onChange={(e) =>
                                updateActivity(block.id, act.id, { description: e.target.value })
                              }
                              rows={2}
                              placeholder="Description..."
                              className="w-full rounded-[4px] border border-slate-200 bg-white p-2 text-xs text-[#0F172A] outline-none focus:border-slate-400"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeActivity(block.id, act.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'materials' && (
                    <div className="space-y-2 p-3.5">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => addMaterial(block.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#0F172A]"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add material
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {block.materials.map((mat) => (
                          <div
                            key={mat.id}
                            className="flex items-center gap-2 rounded-[5px] border border-slate-100 bg-slate-50/50 px-2 py-1.5"
                          >
                            <input
                              type="checkbox"
                              checked={mat.required}
                              onChange={(e) =>
                                updateMaterial(block.id, mat.id, { required: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-slate-800 focus:ring-slate-400"
                            />
                            <input
                              value={mat.name}
                              onChange={(e) => updateMaterial(block.id, mat.id, { name: e.target.value })}
                              placeholder="Item..."
                              className="flex-1 bg-transparent text-xs text-[#0F172A] outline-none"
                            />
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                mat.required ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {mat.required ? 'Req' : 'Opt'}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeMaterial(block.id, mat.id)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'bulletin' && (
                    <div className="space-y-2 p-3.5">
                      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                        <input
                          value={block.bulletin.title}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              bulletin: { ...block.bulletin, title: e.target.value },
                            })
                          }
                          placeholder="Bulletin title..."
                          className="rounded-[5px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] outline-none focus:border-slate-400"
                        />
                        <input
                          type="date"
                          value={block.bulletin.date}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              bulletin: { ...block.bulletin, date: e.target.value },
                            })
                          }
                          className="rounded-[5px] border border-slate-200 bg-white px-2.5 py-1 text-xs text-[#0F172A] outline-none focus:border-slate-400"
                        />
                      </div>
                      <textarea
                        value={block.bulletin.body}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            bulletin: { ...block.bulletin, body: e.target.value },
                          })
                        }
                        rows={2}
                        placeholder="Bulletin message..."
                        className="w-full rounded-[5px] border border-slate-200 bg-white p-2 text-xs text-[#0F172A] outline-none focus:border-slate-400"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
