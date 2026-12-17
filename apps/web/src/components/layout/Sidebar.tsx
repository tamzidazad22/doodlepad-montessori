'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useSearchParams, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  BookOpen,
  Users,
  Calendar,
  MessageSquare,
  LogOut,
  Settings,
  FileText,
  Menu,
  X,
  TrendingUp,
  CreditCard,
  Clock,
  DollarSign,
  Camera,
  ShieldCheck,
  ChevronDown,
  Check,
  Bot,
  Layers,
  Globe,
  Megaphone,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  User,
} from 'lucide-react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { createClient } from '@/lib/supabase/client'
import { getRoleHomePath, type UserRole } from '@/lib/auth/roles'
import { DEFAULT_MODULE_VISIBILITY, detectArchetype, type ModuleVisibility } from '@/lib/modules'
import { filterNavigationByModules, matchesPath, navigationSection, primaryNavigation, type NavGroup } from '@/lib/navigation'
import { formatShortcut, useModifierKeyLabel } from '@/lib/use-modifier-key'
import { areaForPath, badgeText, type Badges } from '@/lib/badges'
import { useSidebar } from '@/components/layout/SidebarContext'
import { APP_VERSION } from '@/lib/version'

type SchoolMembership = {
  id: string
  name: string
  role: 'operator' | 'teacher_guide' | 'parent' | 'student'
  roleLabel: string
}

const membershipKey = (membership: SchoolMembership) =>
  `${membership.id}:${membership.role}`

const icons = {
  home: LayoutDashboard,
  profile: User,
  user: User,
  attendance: Clock,
  work: FileText,
  assignments: FileText,
  people: Users,
  forms: FileText,
  classes: Users,
  teaching: BookOpen,
  curriculum: BookOpen,
  schedule: Calendar,
  progress: TrendingUp,
  portfolio: TrendingUp,
  announcements: Megaphone,
  newsletters: Mail,
  messages: MessageSquare,
  billing: CreditCard,
  payroll: DollarSign,
  settings: Settings,
  roles: ShieldCheck,
  'policy-consents': ShieldCheck,
  account: Settings,
  family: Users,
  feed: Camera,
  activity: Camera,
  planning: BookOpen,
  learning: BookOpen,
  today: LayoutDashboard,
  admissions: FileText,
  staff: Users,
  whiteboard: Presentation,
  timesheets: Calendar,
}

function getModuleIcon(title: string) {
  const lower = title.toLowerCase()
  if (lower.includes('communication') || lower.includes('message') || lower.includes('announcement')) {
    return MessageSquare
  }
  if (lower.includes('overview') || lower.includes('dashboard') || lower.includes('home')) {
    return LayoutDashboard
  }
  if (
    lower.includes('student') ||
    lower.includes('children') ||
    lower.includes('admission') ||
    lower.includes('learner') ||
    lower.includes('people') ||
    lower.includes('family')
  ) {
    return Users
  }
  if (lower.includes('campus management') || lower.includes('campus program')) {
    return Layers
  }
  if (
    lower.includes('learning') ||
    lower.includes('studio') ||
    lower.includes('care') ||
    lower.includes('today') ||
    lower.includes('curriculum') ||
    lower.includes('program')
  ) {
    return BookOpen
  }
  if (
    lower.includes('finance') ||
    lower.includes('staff') ||
    lower.includes('billing') ||
    lower.includes('payroll')
  ) {
    return CreditCard
  }
  if (lower.includes('admin') || lower.includes('setting') || lower.includes('role')) {
    return Settings
  }
  return Layers
}

export function Sidebar({
  role,
  schoolName,
  schoolLogoUrl,
  moduleVisibility = DEFAULT_MODULE_VISIBILITY,
}: {
  role: UserRole
  schoolName: string | null
  schoolLogoUrl: string | null
  moduleVisibility?: ModuleVisibility
}) {
  const path = usePathname()
  const tab = useSearchParams().get('tab') || ''
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [badges, setBadges] = useState<Badges>({})
  const [schoolMemberships, setSchoolMemberships] = useState<SchoolMembership[]>([])
  const [activeMembership, setActiveMembership] = useState('')
  const [switchingMembership, setSwitchingMembership] = useState('')
  const [switchError, setSwitchError] = useState('')
  const [isDesktop, setIsDesktop] = useState(false)
  const displaySchoolName = schoolName?.trim() || 'School portal'
  const { isCollapsed, toggleSidebar } = useSidebar()

  // Ensure mobile drawer automatically closes on navigation route change
  useEffect(() => {
    setOpen(false)
  }, [path, tab])

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 768px)')
    const syncDesktopState = () => setIsDesktop(desktopQuery.matches)

    syncDesktopState()
    desktopQuery.addEventListener('change', syncDesktopState)
    return () => desktopQuery.removeEventListener('change', syncDesktopState)
  }, [])

  useEffect(() => {
    let current = true

    const loadSchoolMemberships = async () => {
      try {
        const supabase = createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user?.email) return

        const currentSchoolId =
          typeof user.app_metadata?.school_id === 'string' ? user.app_metadata.school_id : ''
        const metadataRole = user.app_metadata?.role ?? user.user_metadata?.role ?? role
        const currentRole = metadataRole === 'teacher' ? 'teacher_guide' : metadataRole

        const response = await fetch('/api/auth/schools', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: user.email }),
        })
        const result = await response.json().catch(() => ({}))
        if (!current || !response.ok || !Array.isArray(result.schools)) return

        const memberships = result.schools as SchoolMembership[]
        setSchoolMemberships(memberships)
        if (currentSchoolId && typeof currentRole === 'string') {
          setActiveMembership(`${currentSchoolId}:${currentRole}`)
        } else {
          const matchingMembership = memberships.find(
            (membership) => membership.name === displaySchoolName && membership.role === currentRole,
          )
          if (matchingMembership) setActiveMembership(membershipKey(matchingMembership))
        }
      } catch {
        // The school switcher is optional; primary navigation remains available.
      }
    }

    void loadSchoolMemberships()
    return () => {
      current = false
    }
  }, [displaySchoolName, role])

  // Unread counts follow the page: opening Messages or Billing clears that badge.
  useEffect(() => {
    let current = true
    const area = areaForPath(role, path)
    const load = async () => {
      try {
        if (area)
          await fetch('/api/portal/seen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ area }),
          })
        const res = await fetch('/api/portal/badges', { cache: 'no-store' })
        const data = await res.json().catch(() => ({}))
        if (current && res.ok) setBadges(data.badges ?? {})
      } catch {
        // Badges are a convenience; the navigation works without them.
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [path, role])

  const section = navigationSection(role, path, tab)
  const modifier = useModifierKeyLabel()
  const archetype = detectArchetype(moduleVisibility)
  const groups = filterNavigationByModules(primaryNavigation(role, archetype), moduleVisibility, archetype)
  const homeHref = groups[0]?.links[0]?.href ?? '/dashboard'

  // Clicking the already-active item returns to that section's default view.
  function resetToDefault(e: React.MouseEvent, section: string, href: string) {
    e.preventDefault()
    window.dispatchEvent(new CustomEvent('doodlepad:nav-reset', { detail: { section, href } }))
    const [baseHref] = href.split('?')
    if (window.location.search || window.location.hash || window.location.pathname !== baseHref) {
      window.location.href = href
    }
  }

  // Helper to determine if a group contains the current active route
  const isLinkActive = (l: NavGroup['links'][0]) => {
    if (path === '/staff' && section === 'timesheets' && l.section === 'staff') return false
    if (section && l.section && section === l.section) return true
    if (path === l.href) return true
    // Do not let generic root paths ('/parents', '/dashboard') prefix-match subroutes in other groups
    if (l.href === '/parents' || l.href === '/dashboard') return false
    return matchesPath(path, l.href)
  }

  const isGroupActive = (group: NavGroup) => group.links.some(isLinkActive)

  const titledGroups = groups.filter((g) => Boolean(g.groupTitle))
  const activeTitledGroup = titledGroups.find((g) => isGroupActive(g))?.groupTitle

  const [selectedModule, setSelectedModule] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('doodlepad:sidebar-module')
        if (stored === 'all') return 'all'
        if (activeTitledGroup) return activeTitledGroup
        if (stored && titledGroups.some((g) => g.groupTitle === stored)) {
          return stored
        }
      } catch {
        // Storage not available
      }
    }
    return activeTitledGroup || 'all'
  })

  // Validate that selectedModule is 'all' or in titledGroups
  const isSelectedModuleValid =
    selectedModule === 'all' || titledGroups.some((g) => g.groupTitle === selectedModule)
  const effectiveSelectedModule = isSelectedModuleValid ? selectedModule : 'all'

  // Auto-sync selected module when route changes to another module
  const lastLocationRef = useRef('')
  useEffect(() => {
    const currentLocation = `${path}:${section}`
    if (lastLocationRef.current !== currentLocation) {
      lastLocationRef.current = currentLocation
      const activeGroup = titledGroups.find((g) => isGroupActive(g))
      if (
        activeGroup?.groupTitle &&
        effectiveSelectedModule !== 'all' &&
        effectiveSelectedModule !== activeGroup.groupTitle
      ) {
        setSelectedModule(activeGroup.groupTitle)
        try {
          localStorage.setItem('doodlepad:sidebar-module', activeGroup.groupTitle)
        } catch {
          // ignore
        }
      }
    }
  }, [path, section, titledGroups, effectiveSelectedModule])

  const handleSelectModule = (mod: string) => {
    setSelectedModule(mod)
    try {
      localStorage.setItem('doodlepad:sidebar-module', mod)
    } catch {
      // ignore
    }
    if (mod !== 'all') {
      setExpandedSections((prev) => ({ ...prev, [mod]: true }))
      const targetGroup = titledGroups.find((g) => g.groupTitle === mod)
      const firstLink = targetGroup?.links[0]
      if (firstLink?.href) {
        router.push(firstLink.href)
      }
    }
  }

  const isFiltered = effectiveSelectedModule !== 'all'
  const visibleGroups = isFiltered
    ? [
        ...groups.filter((g) => !g.groupTitle),
        ...groups.filter((g) => g.groupTitle === effectiveSelectedModule),
      ]
    : groups

  const activeModuleTitle = effectiveSelectedModule === 'all' ? 'All Modules' : effectiveSelectedModule
  const ActiveModuleIcon = effectiveSelectedModule === 'all' ? Globe : getModuleIcon(effectiveSelectedModule)

  // Collapsed by default: only the section containing the currently active route is expanded
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    groups.forEach((g, idx) => {
      const key = g.groupTitle || `group-${idx}`
      initial[key] = isGroupActive(g)
    })
    return initial
  })

  // When navigation changes, expand its section while preserving the user's other toggles.
  const navigationLocation = `${path}:${section}`
  const [expandedForLocation, setExpandedForLocation] = useState(navigationLocation)
  if (expandedForLocation !== navigationLocation) {
    setExpandedForLocation(navigationLocation)
    const activeGroup = groups.find((g) => isGroupActive(g))
    if (activeGroup?.groupTitle) {
      setExpandedSections((prev) => {
        if (!prev[activeGroup.groupTitle!]) {
          return { ...prev, [activeGroup.groupTitle!]: true }
        }
        return prev
      })
    }
  }

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  const getGroupBadgeCount = (group: NavGroup) => {
    const seenSections = new Set<string>()
    let count = 0
    for (const l of group.links) {
      if (!seenSections.has(l.section)) {
        seenSections.add(l.section)
        count += badges[l.section] ?? 0
      }
    }
    return count
  }

  const slugify = (text: string) =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

  const navRef = useRef<HTMLElement>(null)
  const [canScrollDown, setCanScrollDown] = useState(false)

  const checkScroll = useCallback(() => {
    const el = navRef.current
    if (!el) return
    const hasOverflow = el.scrollHeight > el.clientHeight + 4
    const notAtBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 8
    setCanScrollDown(hasOverflow && notAtBottom)
  }, [])

  useEffect(() => {
    checkScroll()
    const el = navRef.current
    if (!el) return

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        checkScroll()
      })
      observer.observe(el)
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild)
      }
    }

    window.addEventListener('resize', checkScroll)
    const timer = setTimeout(checkScroll, 220)

    return () => {
      window.removeEventListener('resize', checkScroll)
      observer?.disconnect()
      clearTimeout(timer)
    }
  }, [checkScroll, expandedSections, open, effectiveSelectedModule, isCollapsed])

  const handleScrollDown = () => {
    const el = navRef.current
    if (!el) return
    el.scrollBy({ top: 120, behavior: 'smooth' })
  }

  const signOut = async () => {
    await createClient().auth.signOut()
    window.location.href = '/login'
  }

  const switchSchool = async (membership: SchoolMembership) => {
    const key = membershipKey(membership)
    if (key === activeMembership || switchingMembership) return

    setSwitchError('')
    setSwitchingMembership(key)

    try {
      const response = await fetch('/api/auth/select-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: membership.id, role: membership.role }),
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'We could not switch schools. Please try again.')
      }

      const { error: refreshError } = await createClient().auth.refreshSession()
      if (refreshError) throw refreshError

      const redirect =
        typeof result.redirect === 'string' && /^\/(?![/\\])/.test(result.redirect)
          ? result.redirect
          : getRoleHomePath(membership.role)
      window.location.assign(redirect)
    } catch (contextError) {
      setSwitchError(
        contextError instanceof Error
          ? contextError.message
          : 'We could not switch schools. Please try again.',
      )
      setSwitchingMembership('')
    }
  }

  const renderNavLink = (l: (typeof groups)[0]['links'][0], isInteractive = true) => {
    const Icon =
      (l.icon && icons[l.icon as keyof typeof icons]) ||
      icons[l.section as keyof typeof icons] ||
      BookOpen
    const isActive = section === l.section
    const badgeCount = badges[l.section] ?? 0

    return (
      <Link
        key={l.href}
        href={l.href}
        title={l.label}
        aria-label={l.label}
        tabIndex={isInteractive ? 0 : -1}
        onClick={(e) => {
          setOpen(false)
          if (isActive) resetToDefault(e, l.section, l.href)
        }}
        aria-current={isActive ? 'page' : undefined}
        className={`flex min-h-11 items-center rounded-lg text-sm font-medium touch-manipulation select-none transition-colors ${
          isCollapsed
            ? 'relative gap-3 px-4 py-2.5 md:gap-0 md:justify-center md:px-0 md:py-2.5'
            : 'relative gap-3 px-4 py-2.5'
        } ${
          isActive
            ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]'
            : 'text-slate-400 hover:bg-white/5 hover:text-white'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>{l.label}</span>
        {badgeCount > 0 && (
          <>
            <span
              className={`ml-auto min-w-5 rounded-full bg-[var(--emerald)] px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-white ${
                isCollapsed ? 'md:hidden' : ''
              }`}
              aria-label={`${badgeCount} ${role === 'operator' ? 'to review' : 'new'}`}
            >
              {badgeText(badgeCount)}
            </span>
            {isCollapsed && (
              <span
                className="absolute right-1.5 top-1.5 hidden h-2 w-2 rounded-full bg-[var(--emerald)] md:block"
                aria-label={`${badgeCount} new`}
              />
            )}
          </>
        )}
      </Link>
    )
  }

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-1 border-b border-[var(--line)] bg-white pl-2 pr-4 pt-[env(safe-area-inset-top)] md:hidden">
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--navy)] active:bg-[var(--bg-soft)]"
          aria-label="Open navigation"
          aria-controls="school-navigation"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="truncate font-semibold">{displaySchoolName}</span>
      </div>

      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-900/40 touch-none select-none md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="school-navigation"
        aria-label="Main navigation"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
        }}
        className={`fixed left-0 top-0 z-50 h-dvh max-w-[85vw] flex-col overscroll-contain bg-[var(--navy)] touch-manipulation pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-[width] duration-200 ease-in-out ${
          isCollapsed ? 'w-60 md:w-16' : 'w-60'
        } ${open ? 'flex' : 'hidden md:flex'}`}
      >
        <header
          className={`border-b border-white/10 px-4 py-4 ${isCollapsed ? 'md:px-2' : ''}`}
        >
          <div
            className={`flex items-center justify-between gap-2 ${
              isCollapsed ? 'md:flex-col md:justify-center' : ''
            }`}
          >
            <Link
              href={homeHref}
              onClick={(e) => {
                setOpen(false)
                if (path === homeHref) resetToDefault(e, groups[0]?.links[0]?.section ?? '', homeHref)
              }}
              className={`flex min-w-0 flex-1 items-center gap-3 ${
                isCollapsed ? 'md:flex-none md:justify-center' : ''
              }`}
              title={displaySchoolName}
            >
              {schoolLogoUrl ? (
                <Image
                  src={schoolLogoUrl}
                  alt=""
                  width={36}
                  height={36}
                  unoptimized
                  className="h-9 w-9 shrink-0 rounded-md bg-white p-1 object-contain"
                />
              ) : (
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/10 text-sm font-bold text-white ring-1 ring-inset ring-white/15"
                  aria-hidden="true"
                >
                  {displaySchoolName.charAt(0).toUpperCase()}
                </span>
              )}
              <span
                className={`truncate text-sm font-semibold leading-snug tracking-tight text-white ${
                  isCollapsed ? 'md:hidden' : ''
                }`}
              >
                {displaySchoolName}
              </span>
            </Link>
            {schoolMemberships.length > 1 && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label="Switch school or role"
                    title="Switch school or role"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 ${
                      isCollapsed ? 'md:hidden' : ''
                    }`}
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="start"
                    sideOffset={8}
                    className="z-[70] min-w-64 max-w-80 rounded-[13px] border border-[var(--line)] bg-white p-1.5 shadow-lg"
                  >
                    <DropdownMenu.Label className="px-2.5 py-2 text-xs font-semibold text-[var(--slate)]">
                      Switch school or role
                    </DropdownMenu.Label>
                    {schoolMemberships.map((membership) => {
                      const key = membershipKey(membership)
                      const isActive = key === activeMembership
                      const isSwitching = key === switchingMembership

                      return (
                        <DropdownMenu.Item
                          key={key}
                          disabled={Boolean(switchingMembership)}
                          onSelect={() => void switchSchool(membership)}
                          className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 outline-none transition-colors data-[disabled]:cursor-wait data-[disabled]:opacity-60 data-[highlighted]:bg-[var(--bg-soft)]"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[var(--navy)]">
                              {membership.name}
                            </span>
                            <span className="block text-xs text-[var(--slate)]">
                              {isSwitching ? 'Switching…' : membership.roleLabel}
                            </span>
                          </span>
                          {isActive && (
                            <Check
                              className="h-4 w-4 shrink-0 text-[var(--emerald)]"
                              aria-label="Current school and role"
                            />
                          )}
                        </DropdownMenu.Item>
                      )
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}
            <button
              aria-label="Close navigation"
              type="button"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white active:bg-white/10 md:hidden"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white md:flex"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {switchError && (
            <p
              role="alert"
              className={`mt-2 text-xs leading-relaxed text-red-300 ${
                isCollapsed ? 'md:hidden' : ''
              }`}
            >
              {switchError}
            </p>
          )}
        </header>

        {titledGroups.length > 1 && (
          <div
            className={`border-b border-white/10 px-3 py-2.5 ${
              isCollapsed ? 'md:hidden' : ''
            }`}
          >
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="Filter navigation by module"
                  className="group flex w-full items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
                >
                  <div className="flex min-w-0 items-center gap-2 truncate">
                    <ActiveModuleIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span className="truncate">{activeModuleTitle}</span>
                  </div>
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  sideOffset={6}
                  className="z-[80] min-w-[210px] rounded-[11px] border border-[var(--line)] bg-white p-1.5 shadow-xl outline-none"
                >
                  <DropdownMenu.Label className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--slate)]">
                    Workspace Module
                  </DropdownMenu.Label>
                  <DropdownMenu.Item
                    onSelect={() => handleSelectModule('all')}
                    className="flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--navy)] outline-none transition-colors data-[highlighted]:bg-[var(--bg-soft)]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5 truncate">
                      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      <span className="truncate font-semibold">All Modules</span>
                    </div>
                    {effectiveSelectedModule === 'all' && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--emerald)]" aria-label="Current selection" />
                    )}
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-[var(--line)]" />
                  {titledGroups.map((group) => {
                    const title = group.groupTitle!
                    const Icon = getModuleIcon(title)
                    const isSelected = effectiveSelectedModule === title

                    return (
                      <DropdownMenu.Item
                        key={title}
                        onSelect={() => handleSelectModule(title)}
                        className="flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--navy)] outline-none transition-colors data-[highlighted]:bg-[var(--bg-soft)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          <span className="truncate">{title}</span>
                        </div>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--emerald)]" aria-label="Current selection" />
                        )}
                      </DropdownMenu.Item>
                    )
                  })}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <nav
            ref={navRef}
            onScroll={checkScroll}
            aria-label="Main sections"
            className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3 scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
          {visibleGroups.map((group, groupIdx) => {
            const groupKey = group.groupTitle || `group-${groupIdx}`
            const hasTitle = Boolean(group.groupTitle)

            if (isFiltered) {
              return (
                <div key={groupKey} className="space-y-1">
                  <div className="space-y-1">
                    {group.links.map((l) => renderNavLink(l, true))}
                  </div>
                </div>
              )
            }

            const isOpen = hasTitle ? Boolean(expandedSections[groupKey]) : true
            const sectionSlug = slugify(groupKey)
            const headerId = `nav-header-${sectionSlug}`
            const contentId = `nav-section-${sectionSlug}`
            const groupActive = isGroupActive(group)
            const groupBadgeCount = getGroupBadgeCount(group)
            const showGroupLinks = isOpen || (isCollapsed && isDesktop)

            return (
              <div key={groupKey} className="space-y-1">
                {group.groupTitle && (
                  <>
                    <button
                      type="button"
                      id={headerId}
                      aria-controls={contentId}
                      aria-expanded={isOpen}
                      onClick={() => toggleSection(groupKey)}
                      className={`group flex min-h-11 w-full items-center justify-between rounded-md px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider touch-manipulation transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400/50 ${
                        isCollapsed ? 'md:hidden' : ''
                      } ${
                        groupActive
                          ? 'text-slate-200 hover:bg-white/10'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate">{group.groupTitle}</span>
                        {!isOpen && groupActive && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--emerald)]"
                            aria-label="Active section"
                          />
                        )}
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-1.5">
                        {!isOpen && groupBadgeCount > 0 && (
                          <span
                            className="min-w-4 rounded-full bg-[var(--emerald)] px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white shadow-xs"
                            aria-label={`${groupBadgeCount} ${role === 'operator' ? 'to review' : 'unread'}`}
                          >
                            {badgeText(groupBadgeCount)}
                          </span>
                        )}
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ease-in-out group-hover:text-slate-200 ${
                            isOpen ? 'rotate-0 text-slate-300' : '-rotate-90'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                    {isCollapsed && (
                      <div className="mx-1 my-2 hidden h-px bg-white/10 md:block" />
                    )}
                  </>
                )}

                <div
                  id={contentId}
                  role="region"
                  aria-labelledby={group.groupTitle ? headerId : undefined}
                  aria-hidden={!showGroupLinks}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-in-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                  } ${
                    isCollapsed
                      ? 'md:grid-rows-[1fr] md:opacity-100 md:pointer-events-auto'
                      : ''
                  }`}
                >
                  <div className="overflow-hidden space-y-1">
                    {group.links.map((l) => renderNavLink(l, showGroupLinks))}
                  </div>
                </div>
              </div>
            )
          })}
        </nav>

        {canScrollDown && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center pb-1.5 pt-6 bg-gradient-to-t from-[var(--navy)] via-[var(--navy)]/80 to-transparent transition-opacity duration-200">
            <button
              type="button"
              tabIndex={-1}
              onClick={handleScrollDown}
              aria-label="Scroll down to see more menu items"
              title="Scroll down"
              className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-300 shadow-sm backdrop-blur-xs transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

        <footer className="space-y-1 border-t border-white/10 px-3 py-4">
          {(role === 'operator' || role === 'teacher_guide') && (
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                window.dispatchEvent(new CustomEvent('open-copilot'))
              }}
              aria-label="Open Copilot"
              title="Copilot (⌘J)"
              className={`flex min-h-11 w-full items-center justify-between rounded-lg px-4 py-2.5 text-sm font-medium text-slate-400 touch-manipulation transition-colors hover:bg-white/5 hover:text-white ${
                isCollapsed ? 'md:justify-center md:px-0' : ''
              }`}
            >
              <div className={`flex items-center gap-3 ${isCollapsed ? 'md:gap-0' : ''}`}>
                <Bot className="h-4 w-4 shrink-0 text-[#10B981]" />
                <span className={isCollapsed ? 'md:hidden' : ''}>Copilot</span>
              </div>
              <kbd
                className={`hidden items-center rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline-flex ${
                  isCollapsed ? 'md:hidden' : ''
                }`}
              >
                {formatShortcut(modifier, 'J')}
              </kbd>
            </button>
          )}
          {(role === 'teacher_guide' || role === 'student') && (
            <Link
              href={role === 'student' ? '/student-account' : '/teacher-account'}
              onClick={() => setOpen(false)}
              aria-current={section === 'account' ? 'page' : undefined}
              title="Account"
              aria-label="Account"
              className={`flex min-h-11 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium touch-manipulation transition-colors ${
                isCollapsed ? 'md:justify-center md:gap-0 md:px-0' : ''
              } ${
                section === 'account'
                  ? 'bg-[var(--emerald-tint)] text-[var(--emerald)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className={isCollapsed ? 'md:hidden' : ''}>Account</span>
            </Link>
          )}
          <button
            onClick={signOut}
            title="Sign out"
            aria-label="Sign out"
            className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-400 touch-manipulation transition-colors hover:text-white ${
              isCollapsed ? 'md:justify-center md:gap-0 md:px-0' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className={isCollapsed ? 'md:hidden' : ''}>Sign out</span>
          </button>
          {isCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Expand sidebar"
              title="Expand sidebar (⌘B)"
              className="hidden min-h-11 w-full items-center justify-center rounded-lg py-2.5 text-slate-400 transition-colors hover:bg-white/5 hover:text-white md:flex"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <p
            className={`px-4 pt-2 text-[10px] text-slate-400 ${
              isCollapsed ? 'md:hidden' : ''
            }`}
            title={`Doodlepad v${APP_VERSION}`}
          >
            Powered by Doodlepad · v{APP_VERSION}
          </p>
        </footer>
      </aside>
    </>
  )
}
