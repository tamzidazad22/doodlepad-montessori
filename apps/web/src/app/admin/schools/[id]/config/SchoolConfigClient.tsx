'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter, usePathname } from 'next/navigation'
import {
  Pencil,
  ArrowLeft,
  Check,
  ChevronRight,
  Info,
  Link2,
  Save,
  AlertCircle,
  Sliders,
  Users,
} from 'lucide-react'
import {
  DOMAINS,
  MODULE_DEFINITIONS,
  normalizeModuleVisibility,
  SUBMODULE_DEFINITIONS,
  type DomainKey,
  type ModuleDefinitionKey,
  type ModuleVisibility,
  type SubmoduleKey,
} from '@/lib/modules'
import {
  MONTESSORI_ENVIRONMENTS,
  normalizeEnvironments,
  type MontessoriEnvironment,
} from '@/lib/montessori-environments'
import {
  buildSchoolConfigPayload,
  domainCounts,
  toggleDomain,
  isModuleOn,
  sameCapabilities,
  setEnvironments,
  submodulesOfModule,
  toggleModule,
  toggleSubmodule,
  type ConfigChange,
} from '@/lib/module-config'
import { AdminHeader } from '@/components/admin/AdminHeader'
import SchoolUsersTab from './SchoolUsersTab'
import SchoolParentsTab from './SchoolParentsTab'
import type { PlatformRole } from '@/lib/role-hierarchy'
import { COMMON_TIME_ZONES, formatTimeZoneLabel } from '@/lib/school-settings'

interface Props {
  school: { id: string; name: string; time_zone?: string | null }
  initialVisibility: ModuleVisibility
  actorEmail?: string | null
  actorRole?: string | null
}

// Finance mixes money coming in with money going out; show them as two clearly separate groups.
const FINANCE_GROUPS: Array<{ label: string; hint: string; modules: ModuleDefinitionKey[] }> = [
  { label: 'Tuition & Inbound Revenue', hint: 'Money coming in from families and funding programs.', modules: ['tuition_billing', 'vouchers_esa'] },
  { label: 'Staff, Payroll & Outbound Expenses', hint: 'Money going out to the people who run the school.', modules: ['staff_teachers', 'payroll_compensation'] },
]

const SUB_NAME = new Map(SUBMODULE_DEFINITIONS.map((s) => [s.key, s.name]))

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 ${
        checked ? 'border-[var(--emerald-dark,#059669)] bg-[var(--emerald,#10b981)]' : 'border-slate-300 bg-slate-200'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`}
      />
    </button>
  )
}

export default function SchoolConfigClient({ school, initialVisibility, actorEmail, actorRole }: Props) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const tabParam = searchParams.get('tab')
  const activeTab: 'modules' | 'users' | 'parents' = tabParam === 'users' ? 'users' : tabParam === 'parents' ? 'parents' : 'modules'

  const [usersCount, setUsersCount] = useState<number | null>(null)

  const [saved, setSaved] = useState<ModuleVisibility>(initialVisibility)
  const [savedDetails, setSavedDetails] = useState({
    name: school.name,
    time_zone: school.time_zone || 'America/Chicago',
  })
  const [name, setName] = useState(school.name)
  const [timeZone, setTimeZone] = useState(school.time_zone || 'America/Chicago')
  const [editingDetails, setEditingDetails] = useState(false)
  const [visibility, setVisibility] = useState<ModuleVisibility>(initialVisibility)
  const [notes, setNotes] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Fetch initial users count for school
  useEffect(() => {
    let mounted = true
    fetch('/api/admin/users')
      .then((res) => res.json())
      .then((data) => {
        if (!mounted) return
        if (data?.users && Array.isArray(data.users)) {
          const count = data.users.filter((u: any) => u.school?.id === school.id).length
          setUsersCount(count)
        }
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [school.id])

  const handleTabChange = (nextTab: 'modules' | 'users' | 'parents') => {
    const params = new URLSearchParams(searchParams.toString())
    if (nextTab === 'users') {
      params.set('tab', 'users')
    } else if (nextTab === 'parents') {
      params.set('tab', 'parents')
    } else {
      params.set('tab', 'modules')
    }
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  const detailsDirty =
    name.trim() !== savedDetails.name ||
    timeZone !== savedDetails.time_zone
  const dirty = useMemo(() => !sameCapabilities(saved, visibility), [saved, visibility]) || detailsDirty

  const showToast = useCallback((message: string, tone: 'success' | 'error') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, tone })
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }, [])

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const commit = (change: ConfigChange) => {
    setVisibility(change.visibility)
    setNotes(change.notes)
  }

  const environments = normalizeEnvironments(visibility.environments ?? [])
  const savedEnvironments = normalizeEnvironments(saved.environments ?? [])

  const handleEnvironmentToggle = (key: MontessoriEnvironment) => {
    const next = environments.includes(key) ? environments.filter((env) => env !== key) : [...environments, key]
    commit(setEnvironments(visibility, next))
  }

  const handleSave = async () => {
    if (!name.trim()) {
      showToast('School name is required.', 'error')
      return
    }
    if (environments.length === 0 && savedEnvironments.length > 0) {
      showToast('Choose at least one environment: Nido, Toddler or Primary.', 'error')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/schools', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          buildSchoolConfigPayload({
            schoolId: school.id,
            name,
            visibility,
            time_zone: timeZone,
            // Schools set up before environments existed stay unset until an admin picks some.
            ...(environments.length > 0 ? { environments } : {}),
          }),
        ),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save the configuration.')
      const next = data.school?.module_visibility ? normalizeModuleVisibility(data.school.module_visibility) : visibility
      setSaved(next)
      setVisibility(next)
      setNotes([])
      const nextDetails = {
        name: data.school?.name ?? name.trim(),
        time_zone: data.school?.time_zone ?? timeZone,
      }
      setSavedDetails(nextDetails)
      setName(nextDetails.name)
      setTimeZone(nextDetails.time_zone)
      setEditingDetails(false)
      showToast('School changes saved.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save the configuration.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDiscard = () => {
    setVisibility(saved)
    setName(savedDetails.name)
    setTimeZone(savedDetails.time_zone)
    setEditingDetails(false)
    setNotes([])
  }

  const handleSignOut = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  const enabledCount = SUBMODULE_DEFINITIONS.filter((s) => visibility[s.key]).length

  const renderModule = (moduleKey: ModuleDefinitionKey) => {
    const def = MODULE_DEFINITIONS.find((m) => m.key === moduleKey)!
    const on = isModuleOn(visibility, moduleKey)
    const subs = SUBMODULE_DEFINITIONS.filter((s) => s.module === moduleKey)
    const activeSubs = submodulesOfModule(moduleKey).filter((k) => visibility[k]).length
    return (
      <div key={moduleKey} className="rounded-xl border border-[var(--line)] bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--navy)]">{def.name}</h3>
            <span className="text-xs font-semibold text-slate-400">{activeSubs}/{subs.length} active</span>
          </div>
          <Switch checked={on} onChange={(next) => commit(toggleModule(visibility, moduleKey, next))} label={`Enable ${def.name}`} />
        </div>
        <ul className="divide-y divide-[var(--line)]">
          {subs.map((s) => (
            <li key={s.key} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${visibility[s.key] ? 'text-[var(--navy)]' : 'text-slate-500'}`} title={s.description}>{s.name}</p>
                {s.dependencies.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {s.dependencies.map((dep: SubmoduleKey) => (
                      <span
                        key={dep}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        Requires {SUB_NAME.get(dep)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <Switch checked={visibility[s.key] === true} onChange={(next) => commit(toggleSubmodule(visibility, s.key, next))} label={`Enable ${s.name}`} />
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      <AdminHeader
        currentTab="schools"
        actorEmail={actorEmail}
        actorRole={actorRole}
        onSignOut={handleSignOut}
      />
      <header className="sticky top-[60px] z-30 bg-white/95 backdrop-blur-md border-b border-[var(--line)] shadow-xs">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-medium text-slate-500">
            <Link href="/admin" className="hover:text-[var(--navy)]">Admin</Link>
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
            <Link href="/admin/schools" className="hover:text-[var(--navy)]">Schools</Link>
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
            <span className="max-w-[16rem] truncate">{savedDetails.name}</span>
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
            <span className="font-semibold text-[var(--navy)]" aria-current="page">
              {activeTab === 'users' ? 'School Users' : activeTab === 'parents' ? 'School Parents' : 'Configure Capabilities'}
            </span>
          </nav>

          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Link
                href="/admin/schools"
                className="mt-0.5 inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </Link>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold text-[var(--navy)]">{savedDetails.name}</h1>
                  {savedEnvironments.length > 0 ? (
                    MONTESSORI_ENVIRONMENTS.filter((env) => savedEnvironments.includes(env.key)).map((env) => (
                      <span
                        key={env.key}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700"
                      >
                        {env.label}
                      </span>
                    ))
                  ) : (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-500">
                      Environments not set
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {activeTab === 'modules'
                    ? `${enabledCount} of ${SUBMODULE_DEFINITIONS.length} features switched on`
                    : activeTab === 'users'
                    ? `${usersCount !== null ? usersCount : '...'} users affiliated with this school`
                    : 'Families and parent consent status'}
                </p>
              </div>
            </div>

          </div>

          {/* Decentralized School Workspace Tabs: Modules & Users */}
          <div className="mt-5 flex items-center gap-2 border-b border-[var(--line)]">
            <button
              type="button"
              onClick={() => handleTabChange('modules')}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'modules'
                  ? 'border-[var(--navy)] text-[var(--navy)]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sliders className="h-4 w-4" aria-hidden="true" />
              <span>Modules</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('users')}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'users'
                  ? 'border-[var(--navy)] text-[var(--navy)]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Users</span>
              {usersCount !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold transition-colors ${
                    activeTab === 'users'
                      ? 'bg-[var(--navy)] text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {usersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('parents')}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-b-2 transition-all cursor-pointer ${
                activeTab === 'parents'
                  ? 'border-[var(--navy)] text-[var(--navy)]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Parents</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {activeTab === 'users' ? (
          <SchoolUsersTab
            school={{
              id: school.id,
              name: savedDetails.name,
            }}
            actorRole={actorRole as PlatformRole | null}
            actorEmail={actorEmail}
            onCountChange={setUsersCount}
          />
        ) : activeTab === 'parents' ? (
          <SchoolParentsTab schoolId={school.id} />
        ) : (
          <>
            {notes.length > 0 && (
              <div role="status" className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  {notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              </div>
            )}

            <section aria-labelledby="school-details" className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-xs sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 id="school-details" className="text-base font-extrabold text-[var(--navy)]">School details</h2>
                <button
                  type="button"
                  onClick={() => setEditingDetails((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  {editingDetails ? 'Done' : 'Edit Details'}
                </button>
              </div>
              {editingDetails ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="school-name" className="text-xs font-bold text-slate-600">School name</label>
                    <input
                      id="school-name"
                      value={name}
                      maxLength={120}
                      onChange={(e) => setName(e.target.value)}
                      className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] focus:border-[var(--navy)] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="school-timezone" className="text-xs font-bold text-slate-600">Time zone</label>
                    <select
                      id="school-timezone"
                      value={timeZone}
                      onChange={(e) => setTimeZone(e.target.value)}
                      className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] focus:border-[var(--navy)] focus:outline-none"
                    >
                      {COMMON_TIME_ZONES.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                      {!COMMON_TIME_ZONES.some((tz) => tz.value === timeZone) && (
                        <option value={timeZone}>{timeZone}</option>
                      )}
                    </select>
                  </div>
                </div>
              ) : (
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs font-bold text-slate-500">School name</dt><dd className="font-semibold text-[var(--navy)]">{name}</dd></div>
                  <div><dt className="text-xs font-bold text-slate-500">Time zone</dt><dd className="font-semibold text-[var(--navy)]">{formatTimeZoneLabel(timeZone)}</dd></div>
                </dl>
              )}
            </section>

            <section aria-labelledby="school-environments" className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-xs sm:p-5">
              <h2 id="school-environments" className="text-base font-extrabold text-[var(--navy)]">Environments offered</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Choose every environment this school runs. Infant and toddler care logs follow Nido and Toddler.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3" role="group" aria-label="Environments offered">
                {MONTESSORI_ENVIRONMENTS.map((env) => {
                  const selected = environments.includes(env.key)
                  return (
                    <button
                      key={env.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleEnvironmentToggle(env.key)}
                      className={`flex cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
                        selected
                          ? 'border-[var(--emerald)] bg-[var(--emerald-tint,rgba(16,185,129,0.13))]'
                          : 'border-[var(--line)] bg-white hover:border-slate-400'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-bold text-[var(--navy)]">{env.label}</span>
                        <span className="block text-xs text-slate-500">{env.ageRange}</span>
                      </span>
                      {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--emerald-dark,#0E9E72)]" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
              {environments.length === 0 && (
                <p className="mt-2 text-xs font-medium text-amber-700">
                  {savedEnvironments.length > 0 ? 'Choose at least one environment before saving.' : 'No environments set yet for this school.'}
                </p>
              )}
            </section>

            {DOMAINS.map((domain) => {
              const modules = MODULE_DEFINITIONS.filter((m) => m.domain === (domain.key as DomainKey))
              return (
                <section key={domain.key} aria-labelledby={`domain-${domain.key}`} className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-xs sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 id={`domain-${domain.key}`} className="text-base font-extrabold text-[var(--navy)]">{domain.name}</h2>
                      <span className="text-xs font-semibold text-slate-400">{domainCounts(visibility, domain.key as DomainKey).on}/{domainCounts(visibility, domain.key as DomainKey).total} active</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => commit(toggleDomain(visibility, domain.key as DomainKey, true))}
                        className="cursor-pointer rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)] shadow-xs transition-all hover:border-[var(--navy)]"
                      >
                        Enable All
                      </button>
                      <button
                        type="button"
                        onClick={() => commit(toggleDomain(visibility, domain.key as DomainKey, false))}
                        className="cursor-pointer rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-xs transition-all hover:border-[var(--navy)]"
                      >
                        Disable All
                      </button>
                    </div>
                  </div>
                  {domain.key === 'finance' ? (
                    <div className="mt-4 space-y-5">
                      {FINANCE_GROUPS.map((group, i) => (
                        <div key={group.label} className={i > 0 ? 'border-t-2 border-dashed border-[var(--line)] pt-5' : ''}>
                          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">{group.label}</h3>
                          <p className="mb-3 text-xs text-slate-500">{group.hint}</p>
                          <div className="grid gap-4 lg:grid-cols-2">{group.modules.map(renderModule)}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">{modules.map((m) => renderModule(m.key))}</div>
                  )}
                </section>
              )
            })}
          </>
        )}
      </main>

      {activeTab === 'modules' && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <p className={`flex items-center gap-1.5 text-sm font-semibold ${dirty ? 'text-amber-700' : 'text-slate-500'}`}>
              {dirty ? <AlertCircle className="h-4 w-4" aria-hidden="true" /> : <Check className="h-4 w-4 text-[var(--emerald)]" aria-hidden="true" />}
              {dirty ? 'Unsaved changes' : 'All changes saved'}
            </p>
            <div className="flex items-center gap-2">
              {dirty && (
                <button
                  type="button"
                  onClick={handleDiscard}
                  disabled={saving}
                  className="cursor-pointer rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-bold text-[var(--navy)] transition-all hover:border-[var(--navy)] disabled:opacity-50"
                >
                  Discard
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={!dirty || saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border-2 border-[var(--navy)] bg-[var(--navy)] px-4 py-2 text-sm font-bold text-white transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-none"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-6 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.tone === 'error' ? 'border-red-700 bg-red-600' : 'border-slate-700 bg-[#0F172A]'
          }`}
        >
          {toast.tone === 'error' ? <AlertCircle className="h-4 w-4" aria-hidden="true" /> : <Check className="h-4 w-4 text-[var(--emerald)]" aria-hidden="true" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
