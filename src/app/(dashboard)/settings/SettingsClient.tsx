'use client'

import SchoolPayments from '@/components/SchoolPayments'
import { useState } from 'react'
import { Building2, CheckCircle2, Settings } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MODULE_SETTINGS, normalizeModuleVisibility, type ModuleVisibility } from '@/lib/modules'

const GRADES = [
  'Pre-K',
  'K',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
  '11th',
  '12th',
]

type School = {
  id: string
  name: string
  philosophy: string | null
  grade_levels: string[] | null
  module_visibility?: Record<string, unknown> | null
  created_at: string
} | null

export default function SettingsClient({ initialSchool }: { initialSchool: School }) {
  const [school, setSchool] = useState(initialSchool)
  const [name, setName] = useState(initialSchool?.name || '')
  const [philosophy, setPhilosophy] = useState(initialSchool?.philosophy || 'classical')
  const [gradeLevels, setGradeLevels] = useState<string[]>(initialSchool?.grade_levels || [])
  const [moduleVisibility, setModuleVisibility] = useState<ModuleVisibility>(
    normalizeModuleVisibility(initialSchool?.module_visibility),
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const toggleGrade = (grade: string) => {
    setGradeLevels((current) =>
      current.includes(grade) ? current.filter((item) => item !== grade) : [...current, grade],
    )
  }

  const toggleModule = (key: keyof ModuleVisibility) => {
    setModuleVisibility((current) => ({ ...current, [key]: !current[key] }))
  }

  const saveSettings = async () => {
    setSaving(true)
    setSaved(false)
    setError('')
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        philosophy,
        grade_levels: gradeLevels,
        module_visibility: moduleVisibility,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Could not save settings.')
      setSaving(false)
      return
    }
    setSchool(data.school)
    setSaved(true)
    setSaving(false)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveSettings()
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[1.2px] text-[var(--role-operator)]">
          Operator workspace
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--navy)]">Organization Settings</h1>
        <p className="mt-2 max-w-2xl text-[var(--slate)]">
          Manage the school profile, learning philosophy, and grade levels used across Doodlepad.
        </p>
      </div>

      <SchoolPayments />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardContent className="p-6">
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  School name *
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="School name"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Learning philosophy
                </label>
                <Select value={philosophy} onValueChange={setPhilosophy}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classical">Classical</SelectItem>
                    <SelectItem value="montessori">Montessori</SelectItem>
                    <SelectItem value="charlotte_mason">Charlotte Mason</SelectItem>
                    <SelectItem value="project_based">Project-based</SelectItem>
                    <SelectItem value="islamic">Islamic</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Grade levels served
                </label>
                <div className="flex flex-wrap gap-2">
                  {GRADES.map((grade) => (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleGrade(grade)}
                      className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${gradeLevels.includes(grade) ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-[var(--line)] bg-white text-[var(--slate)] hover:border-[var(--emerald)]'}`}
                    >
                      {grade}
                    </button>
                  ))}
                </div>
              </div>
              {error && (
                <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {error}
                </div>
              )}
              {saved && (
                <div className="flex items-center gap-2 rounded-lg border border-green-100 bg-green-50 px-4 py-3 text-sm text-green-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Settings saved.
                </div>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save settings'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-soft)] text-[var(--role-operator)]">
              <Building2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">
              {school?.name || 'School profile'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
              These settings drive course grade targeting and give the operator dashboard a proper
              school identity.
            </p>
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-[10px] bg-[var(--bg-soft)] p-3">
                <span className="text-sm font-medium text-[var(--slate)]">Philosophy</span>
                <Badge variant="secondary">{philosophy.replaceAll('_', ' ')}</Badge>
              </div>
              <div className="rounded-[10px] bg-[var(--bg-soft)] p-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-[var(--slate)]">
                  <Settings className="h-4 w-4" />
                  Grades
                </div>
                <p className="text-sm text-[var(--navy)]">
                  {gradeLevels.length ? gradeLevels.join(', ') : 'All grades / not specified'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardContent className="p-6">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-[var(--navy)]">Portal visibility</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--slate)]">
              Keep Doodlepad simple by hiding modules your school does not use. Hidden modules
              disappear from role navigation and parent/student views.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {MODULE_SETTINGS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleModule(item.key)}
                className={`rounded-xl border p-4 text-left transition-colors ${moduleVisibility[item.key] ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : 'border-[var(--line)] bg-white'}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-[var(--navy)]">{item.label}</p>
                    <p className="mt-1 text-sm leading-6 text-[var(--slate)]">{item.description}</p>
                  </div>
                  <span
                    className={`mt-0.5 rounded-full px-2.5 py-1 text-xs font-bold ${moduleVisibility[item.key] ? 'bg-white text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-[var(--slate)]'}`}
                  >
                    {moduleVisibility[item.key] ? 'On' : 'Hidden'}
                  </span>
                </div>
              </button>
            ))}
          </div>
          <div className="mt-5">
            <Button onClick={saveSettings} disabled={saving}>
              {saving ? 'Saving...' : 'Save visibility'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
