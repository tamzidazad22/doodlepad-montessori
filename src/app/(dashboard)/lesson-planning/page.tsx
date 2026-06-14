'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BookOpen, Sparkles, Clock, ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'

const GRADE_OPTIONS = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']
const PHILOSOPHY_OPTIONS = [
  { value: 'classical', label: 'Classical' },
  { value: 'charlotte_mason', label: 'Charlotte Mason' },
  { value: 'islamic', label: 'Islamic / Faith-Based' },
  { value: 'montessori', label: 'Montessori' },
  { value: 'eclectic', label: 'Eclectic' },
  { value: 'project_based', label: 'Project-Based' },
]
const SUBJECT_OPTIONS = ['Math', 'Language Arts', 'Science', 'History', 'Islamic Studies', 'Arabic', 'Quran', 'Art', 'Music', 'PE', 'Social Studies', 'Other']

interface LessonPlan {
  id: string
  title: string
  subject: string
  grade_levels: string[]
  duration_minutes: number
  objectives: string[]
  materials: string[]
  introduction: string
  main_activity: string
  differentiation: Record<string, string>
  assessment: string
  homework: string
  ai_generated: boolean
  created_at: string
}

interface GeneratedPlan {
  title: string
  objectives: string[]
  materials: string[]
  introduction: string
  main_activity: string
  differentiation: Record<string, string>
  assessment: string
  homework: string
  discussion_prompts: string[]
  worksheet_ideas: string[]
}

export default function LessonPlanningPage() {
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [showGenerator, setShowGenerator] = useState(false)
  const [generatedPlan, setGeneratedPlan] = useState<GeneratedPlan | null>(null)
  const [generateError, setGenerateError] = useState('')
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null)

  // Form state
  const [subject, setSubject] = useState('')
  const [topic, setTopic] = useState('')
  const [gradeLevels, setGradeLevels] = useState<string[]>([])
  const [duration, setDuration] = useState('45')
  const [philosophy, setPhilosophy] = useState('classical')
  const [additionalNotes, setAdditionalNotes] = useState('')

  useEffect(() => {
    fetchLessons()
  }, [])

  async function fetchLessons() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
    if (!school) return

    const { data } = await supabase
      .from('lesson_plans')
      .select('*')
      .eq('school_id', school.id)
      .order('created_at', { ascending: false })

    setLessonPlans(data || [])
    setLoading(false)
  }

  const toggleGrade = (grade: string) => {
    setGradeLevels(prev =>
      prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade]
    )
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!subject || !topic || gradeLevels.length === 0) return

    setGenerating(true)
    setGeneratedPlan(null)
    setGenerateError('')

    try {
      const res = await fetch('/api/ai/lesson-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, topic, gradeLevels, duration, philosophy, additionalNotes }),
      })
      const data = await res.json()
      if (data.lessonPlan) {
        setGeneratedPlan(data.lessonPlan)
        fetchLessons()
      } else {
        setGenerateError(data.error || 'Something went wrong. Please try again.')
      }
    } catch (err) {
      console.error(err)
      setGenerateError('Network error. Please check your connection and try again.')
    } finally {
      setGenerating(false)
    }
  }

  const deletePlan = async (id: string) => {
    const supabase = createClient()
    await supabase.from('lesson_plans').delete().eq('id', id)
    setLessonPlans(prev => prev.filter(p => p.id !== id))
  }

  return (
    <div className="p-8">
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Lesson Planning</h1>
          <p className="text-gray-500 mt-1">AI-powered lesson plans tailored to your curriculum and students.</p>
        </div>
        <Button onClick={() => { setShowGenerator(!showGenerator); setGeneratedPlan(null) }}>
          <Sparkles className="h-4 w-4 mr-2" />
          Generate with AI
        </Button>
      </div>

      {/* AI Generator */}
      {showGenerator && (
        <Card className="mb-8 border-[#F87171]/20 bg-gradient-to-br from-white to-red-50/30">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#F87171] flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div>
                <CardTitle>AI Lesson Generator</CardTitle>
                <p className="text-sm text-gray-500 mt-0.5">Describe your class and get a complete, ready-to-teach lesson plan.</p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGenerate} className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Subject</label>
                  <Select value={subject} onValueChange={setSubject}>
                    <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                    <SelectContent>
                      {SUBJECT_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Teaching Philosophy</label>
                  <Select value={philosophy} onValueChange={setPhilosophy}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PHILOSOPHY_OPTIONS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Lesson Topic</label>
                <Input
                  placeholder="e.g. Introduction to fractions, The life of Prophet Ibrahim, Parts of a plant..."
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Grade Levels <span className="text-gray-400 font-normal">(select all that apply)</span></label>
                <div className="flex flex-wrap gap-2">
                  {GRADE_OPTIONS.map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGrade(g)}
                      className={`px-3 py-1 rounded-full text-sm font-medium border transition-colors ${
                        gradeLevels.includes(g)
                          ? 'bg-[#F87171] text-white border-[#F87171]'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-[#F87171]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Duration (minutes)</label>
                  <Select value={duration} onValueChange={setDuration}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['30', '45', '60', '90'].map(d => <SelectItem key={d} value={d}>{d} minutes</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Additional Notes</label>
                  <Input
                    placeholder="Special requirements, themes..."
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                  />
                </div>
              </div>

              {generateError && (
                <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                  {generateError}
                </div>
              )}

              <Button type="submit" disabled={generating || !subject || !topic || gradeLevels.length === 0} size="lg" className="w-full">
                {generating ? (
                  <><span className="animate-spin mr-2">⟳</span> Generating your lesson plan...</>
                ) : (
                  <><Sparkles className="h-4 w-4 mr-2" /> Generate Lesson Plan</>
                )}
              </Button>
            </form>

            {/* Generated Result */}
            {generatedPlan && (
              <div className="mt-6 border-t border-gray-100 pt-6">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <h3 className="font-semibold text-gray-900">Lesson Plan Generated</h3>
                  <Badge variant="success">AI Generated</Badge>
                </div>

                <div className="bg-white rounded-xl border border-gray-100 p-5 space-y-4">
                  <h2 className="text-xl font-bold text-gray-900">{generatedPlan.title}</h2>

                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2">Learning Objectives</h4>
                    <ul className="space-y-1">
                      {generatedPlan.objectives.map((o, i) => (
                        <li key={i} className="text-sm text-gray-600 flex gap-2"><span className="text-[#F87171] font-bold">{i + 1}.</span>{o}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Materials</h4>
                      <ul className="space-y-1">
                        {generatedPlan.materials.map((m, i) => (
                          <li key={i} className="text-sm text-gray-600 flex gap-2"><span>•</span>{m}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Discussion Prompts</h4>
                      <ul className="space-y-1">
                        {generatedPlan.discussion_prompts?.map((p, i) => (
                          <li key={i} className="text-sm text-gray-600 flex gap-2"><span>•</span>{p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-1">Introduction</h4>
                    <p className="text-sm text-gray-600">{generatedPlan.introduction}</p>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-1">Main Activity</h4>
                    <p className="text-sm text-gray-600">{generatedPlan.main_activity}</p>
                  </div>

                  {Object.keys(generatedPlan.differentiation).length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-2">Multi-Age Differentiation</h4>
                      <div className="grid gap-2">
                        {Object.entries(generatedPlan.differentiation).map(([grade, adaptation]) => (
                          <div key={grade} className="bg-gray-50 rounded-lg p-3">
                            <span className="text-xs font-bold text-[#F87171] uppercase">{grade}</span>
                            <p className="text-sm text-gray-600 mt-0.5">{adaptation}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-1">Assessment</h4>
                      <p className="text-sm text-gray-600">{generatedPlan.assessment}</p>
                    </div>
                    {generatedPlan.homework && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-700 mb-1">Homework</h4>
                        <p className="text-sm text-gray-600">{generatedPlan.homework}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Lesson Plans List */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          All Lesson Plans
          {lessonPlans.length > 0 && <span className="ml-2 text-sm font-normal text-gray-400">({lessonPlans.length})</span>}
        </h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-gray-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : lessonPlans.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200">
            <BookOpen className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">No lesson plans yet</p>
            <p className="text-gray-400 text-sm mt-1">Use the AI generator to create your first lesson plan.</p>
            <Button className="mt-4" onClick={() => setShowGenerator(true)}>
              <Sparkles className="h-4 w-4 mr-2" />Generate First Lesson
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {lessonPlans.map(plan => (
              <Card key={plan.id} className="overflow-hidden">
                <div
                  className="p-5 cursor-pointer hover:bg-gray-50/50 transition-colors"
                  onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                        <BookOpen className="h-5 w-5 text-[#F87171]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-gray-900">{plan.title}</h3>
                          {plan.ai_generated && <Badge variant="secondary">AI</Badge>}
                        </div>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-sm text-gray-500">{plan.subject}</span>
                          <span className="text-gray-300">•</span>
                          <span className="flex items-center gap-1 text-sm text-gray-500">
                            <Clock className="h-3.5 w-3.5" />{plan.duration_minutes} min
                          </span>
                          <span className="text-gray-300">•</span>
                          <span className="text-sm text-gray-500">{plan.grade_levels?.join(', ')}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={(e) => { e.stopPropagation(); deletePlan(plan.id) }}
                        className="p-1.5 text-gray-400 hover:text-red-500 transition-colors rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {expandedPlan === plan.id ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                    </div>
                  </div>
                </div>

                {expandedPlan === plan.id && (
                  <div className="border-t border-gray-100 p-5 bg-gray-50/50 space-y-4">
                    {plan.objectives?.length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Objectives</h4>
                        <ul className="space-y-1">
                          {plan.objectives.map((o, i) => <li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-[#F87171]">{i + 1}.</span>{o}</li>)}
                        </ul>
                      </div>
                    )}
                    {plan.introduction && (
                      <div>
                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Introduction</h4>
                        <p className="text-sm text-gray-700">{plan.introduction}</p>
                      </div>
                    )}
                    {plan.main_activity && (
                      <div>
                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Main Activity</h4>
                        <p className="text-sm text-gray-700">{plan.main_activity}</p>
                      </div>
                    )}
                    {plan.differentiation && Object.keys(plan.differentiation).length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Differentiation</h4>
                        <div className="grid gap-2">
                          {Object.entries(plan.differentiation).map(([grade, text]) => (
                            <div key={grade} className="bg-white rounded-lg border border-gray-100 p-3">
                              <span className="text-xs font-bold text-[#F87171]">{grade}</span>
                              <p className="text-sm text-gray-600 mt-0.5">{text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {plan.assessment && (
                      <div>
                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Assessment</h4>
                        <p className="text-sm text-gray-700">{plan.assessment}</p>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
