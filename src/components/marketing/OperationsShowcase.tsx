'use client'

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Pause,
  Play,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareUserRound,
  UserCog,
  Users,
  WalletCards,
} from 'lucide-react'
import {
  formatShowcaseTimecode,
  getAdjacentShowcaseFeature,
  SHOWCASE_FEATURES,
  SHOWCASE_SEGMENT_SECONDS,
  type ShowcaseFeature,
  type ShowcaseFeatureId,
} from '@/lib/marketing-showcase'
import styles from './OperationsShowcase.module.css'

const TICK_MS = 100
const SEGMENT_MS = SHOWCASE_SEGMENT_SECONDS * 1000

interface NavItem {
  label: string
  icon: LucideIcon
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Students & admissions',
    items: [
      { label: 'Students', icon: GraduationCap },
      { label: 'Families', icon: Users },
      { label: 'Enrolment', icon: ClipboardCheck },
      { label: 'Forms', icon: FileText },
    ],
  },
  {
    label: 'Learning & studios',
    items: [
      { label: 'Classes', icon: LayoutDashboard },
      { label: 'Schedule', icon: CalendarDays },
      { label: 'Curriculum', icon: ReceiptText },
      { label: 'Daily Log & Attendance', icon: ClipboardCheck },
      { label: 'Progress Reports', icon: FileText },
    ],
  },
  {
    label: 'Finance & staff',
    items: [
      { label: 'Invoicing & Billing', icon: CreditCard },
      { label: 'Staff', icon: SquareUserRound },
      { label: 'Payroll', icon: WalletCards },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Settings', icon: Settings },
      { label: 'Roles', icon: UserCog },
    ],
  },
]

const ROSTER = [
  { initials: 'MJ', name: 'Michael Jordan', note: 'Medical note', allergy: 'None' },
  { initials: 'MK', name: 'Michael Keagan', note: '', allergy: 'Peanuts' },
  { initials: 'ML', name: 'Maya Lin', note: '', allergy: 'None' },
]

function PortalSidebar({ activeLabel }: { activeLabel: string }) {
  return (
    <aside className={styles.portalSidebar} aria-label="Portal navigation preview">
      <div className={styles.portalBrand}>
        <span className={styles.brandMark}>d</span>
        <span className={styles.brandWord}>Doodlepad</span>
        <Menu className={styles.mobileMenuIcon} size={14} aria-hidden="true" />
      </div>

      <div className={styles.navGroups}>
        {NAV_GROUPS.map((group) => (
          <div className={styles.navGroup} key={group.label}>
            <p>{group.label}</p>
            {group.items.map(({ label, icon: Icon }) => {
              const isActive = label === activeLabel

              return (
                <div
                  key={label}
                  className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  title={label}
                >
                  <Icon size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>{label}</span>
                  {isActive ? <span className={styles.activeNavNotch} aria-hidden="true" /> : null}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      <div
        className={`${styles.copilotNav} ${activeLabel === 'Copilot' ? styles.navItemActive : ''}`}
        aria-current={activeLabel === 'Copilot' ? 'page' : undefined}
        title="Copilot"
      >
        <Sparkles size={14} aria-hidden="true" />
        <span>Copilot</span>
        {activeLabel === 'Copilot' ? <span className={styles.activeNavNotch} aria-hidden="true" /> : null}
      </div>
    </aside>
  )
}

function SceneHeader({
  feature,
  action,
}: {
  feature: ShowcaseFeature
  action?: ReactNode
}) {
  return (
    <header className={styles.sceneHeader}>
      <div>
        <div className={styles.portalBreadcrumb}>
          <span>Portal</span>
          <span>/</span>
          <span>{feature.shortLabel}</span>
        </div>
        <h3>{feature.pageTitle}</h3>
        <p>{feature.pageDescription}</p>
      </div>
      {action}
    </header>
  )
}

function AttendanceScene({ feature }: { feature: ShowcaseFeature }) {
  return (
    <div className={styles.sceneInner}>
      <SceneHeader
        feature={feature}
        action={
          <button className={`${styles.primaryButton} ${styles.attendanceAction}`} type="button">
            <Check size={13} aria-hidden="true" />
            Mark all present
            <span className={styles.clickRipple} aria-hidden="true" />
          </button>
        }
      />

      <div className={`${styles.toast} ${styles.attendanceToast}`} role="status" aria-live="polite">
        <Check size={13} aria-hidden="true" />
        Marked 3 learners present.
      </div>

      <div className={styles.controlStrip}>
        <div className={styles.controlField}>
          <CalendarDays size={13} aria-hidden="true" />
          <span>Today <b>• Friday, Nov 20, 2026</b></span>
          <ChevronDown size={11} aria-hidden="true" />
        </div>
        <div className={`${styles.controlField} ${styles.searchField}`}>
          <Search size={13} aria-hidden="true" />
          <span>Search roster</span>
        </div>
        <div className={styles.controlField}>
          <span>Grade 3 - Spring</span>
          <ChevronDown size={11} aria-hidden="true" />
        </div>
        <div className={styles.manifestBadge}>
          <ShieldCheck size={13} aria-hidden="true" />
          Safety Manifest (3)
        </div>
      </div>

      <div className={styles.rosterSummary}>
        <div>
          <b>Friday attendance</b>
          <span>3 learners · Grade 3 - Spring</span>
        </div>
        <div className={styles.presentCount}>
          <span className={styles.countBefore}>0 present</span>
          <span className={styles.countAfter}>Present 3</span>
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.portalTable}>
          <thead>
            <tr>
              <th>Learner</th>
              <th>Class</th>
              <th>Care notes</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {ROSTER.map((learner, index) => (
              <tr key={learner.name}>
                <td>
                  <div className={styles.personCell}>
                    <span className={styles.avatar}>{learner.initials}</span>
                    <b>{learner.name}</b>
                  </div>
                </td>
                <td>Grade 3 - Spring</td>
                <td>
                  <span className={learner.allergy === 'Peanuts' ? styles.allergy : ''}>
                    Allergy: {learner.allergy}
                  </span>
                  {learner.note ? <small>{learner.note}</small> : null}
                </td>
                <td>
                  <span className={`${styles.statusSwap} ${styles[`statusDelay${index}`]}`}>
                    <span className={styles.unrecordedStatus}>Unrecorded</span>
                    <span className={styles.presentStatus}><Check size={10} /> Present</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AnimatedCursor className={styles.attendanceCursor} />
    </div>
  )
}

function BillingScene({ feature }: { feature: ShowcaseFeature }) {
  return (
    <div className={styles.sceneInner}>
      <SceneHeader
        feature={feature}
        action={
          <button className={`${styles.primaryButton} ${styles.billingAction}`} type="button">
            <CircleDollarSign size={13} aria-hidden="true" />
            Auto-create invoices
            <span className={styles.clickRipple} aria-hidden="true" />
          </button>
        }
      />

      <div className={`${styles.toast} ${styles.billingToast}`} role="status" aria-live="polite">
        <Check size={13} aria-hidden="true" />
        Generated 24 tuition invoices for November 2026.
      </div>

      <div className={styles.metricGrid}>
        <div className={styles.metricCard}>
          <span>Outstanding</span>
          <strong>$1,050.00</strong>
          <small>3 family balances</small>
        </div>
        <div className={styles.metricCard}>
          <span>Collected this month</span>
          <strong>$18,400.00</strong>
          <small className={styles.positive}>↑ 96% collected</small>
        </div>
        <div className={`${styles.metricCard} ${styles.cycleCard}`}>
          <span>November billing</span>
          <strong>Ready</strong>
          <small>Ready for November 2026 Cycle</small>
        </div>
      </div>

      <div className={`${styles.tableWrap} ${styles.invoiceTable}`}>
        <div className={styles.tableTitleRow}>
          <div><b>November 2026 invoices</b><span>24 invoices · $25,900.00 total</span></div>
          <span className={styles.generatedBadge}><Check size={11} /> Generated</span>
        </div>
        <table className={styles.portalTable}>
          <thead>
            <tr><th>Family</th><th>Tuition plan</th><th>Adjustments</th><th>Parent due</th><th>Status</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Jordan Family</b></td>
              <td>Full-Time Elementary <small>$1,100/mo</small></td>
              <td>State ESA Voucher <small className={styles.positive}>-$800.00</small></td>
              <td><b>$300.00</b></td>
              <td><span className={styles.openBadge}>Open</span></td>
            </tr>
            <tr>
              <td><b>Keagan Family</b></td>
              <td>3-Day Nature Hybrid <small>$750/mo</small></td>
              <td>Sibling Discount <small className={styles.positive}>-$75.00</small></td>
              <td><b>$675.00</b></td>
              <td><span className={styles.openBadge}>Open</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <AnimatedCursor className={styles.billingCursor} />
    </div>
  )
}

const SESSIONS = [
  {
    time: '09:00 AM',
    title: 'Maths: Fibonacci Patterns',
    meta: 'Grade 3 - Spring · Sarah T.',
    place: 'In Session',
    className: styles.sessionEmerald,
  },
  {
    time: '10:30 AM',
    title: 'Outdoor Botany & Ecology',
    meta: 'Mixed Studio · Garden · David K.',
    place: 'Garden',
    className: styles.sessionBlue,
  },
  {
    time: '01:00 PM',
    title: 'Creative Robotics & Coding',
    meta: 'Makerspace · Alex M.',
    place: 'Makerspace',
    className: styles.sessionViolet,
  },
]

function ScheduleScene({ feature }: { feature: ShowcaseFeature }) {
  return (
    <div className={styles.sceneInner}>
      <SceneHeader feature={feature} action={<button className={styles.primaryButton} type="button">Publish schedule</button>} />

      <div className={styles.modeTabs} aria-label="Schedule creation type">
        <span>Standalone session</span>
        <span className={styles.modeTabActive}>Course / subject series</span>
      </div>

      <div className={styles.seriesBuilder}>
        <div><span>Subject</span><b>Maths &amp; Geometry Studio</b></div>
        <div><span>Class</span><b>Grade 3 - Spring</b></div>
        <div><span>Recurring</span><b>Tue, Wed, Fri</b></div>
        <div><span>Time</span><b>09:00 AM <small>(60 min)</small></b></div>
      </div>

      <div className={styles.calendarShell}>
        <div className={styles.calendarHead}>
          <div><b>Friday, Nov 20</b><span>3 studios · 3 guides assigned</span></div>
          <div className={styles.guideStack} aria-label="Assigned guides"><span>ST</span><span>DK</span><span>AM</span></div>
        </div>
        <div className={styles.timeline}>
          {SESSIONS.map((session, index) => (
            <div className={styles.timelineRow} key={session.time}>
              <time>{session.time}</time>
              <div className={`${styles.sessionBlock} ${session.className} ${styles[`sessionDelay${index}`]}`}>
                <div><b>{session.title}</b><span>{session.meta}</span></div>
                <em>{session.place}</em>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function CopilotScene({ feature }: { feature: ShowcaseFeature }) {
  return (
    <div className={`${styles.sceneInner} ${styles.copilotScene}`}>
      <SceneHeader feature={feature} />
      <div className={styles.copilotHeader}>
        <div className={styles.copilotIdentity}><span><Bot size={17} /></span><div><b>Doodlepad School Copilot</b><small>Works with your live school context</small></div></div>
        <div className={styles.contextBadge}><span /> Context-Aware (Sage Montessori)</div>
      </div>

      <div className={styles.chatStream}>
        <div className={styles.operatorMessage}>
          <span className={styles.chatRole}>Tamzid</span>
          <p className={styles.typedPrompt}>Draft our Friday family digest from this week&apos;s botany and math studio logs.</p>
        </div>
        <div className={styles.copilotMessage}>
          <span className={styles.botAvatar}><Sparkles size={14} /></span>
          <div className={styles.streamingReply}>
            <span className={styles.chatRole}>Doodlepad Copilot</span>
            <p><b>Here is your weekly update for 24 families:</b></p>
            <div className={styles.digestCard}>
              <b>🌿 Botany Discovery</b>
              <span>Learners mapped plant cell structures and collected soil pH samples.</span>
            </div>
            <div className={styles.digestCard}>
              <b>📐 Fibonacci Rhythms</b>
              <span>Discovered spiral sequences in pinecones and sunflowers.</span>
            </div>
            <button type="button" className={styles.sendAction}><Check size={12} /> 1-Click Send to All 24 Families</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function AnimatedCursor({ className }: { className: string }) {
  return (
    <span className={`${styles.animatedCursor} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 18 22"><path d="M2 1.5v16l4.1-4.1 3.2 6.1 2.7-1.4-3.1-5.9h5.8L2 1.5Z" /></svg>
    </span>
  )
}

function PortalScene({ feature }: { feature: ShowcaseFeature }) {
  switch (feature.id) {
    case 'attendance':
      return <AttendanceScene feature={feature} />
    case 'billing':
      return <BillingScene feature={feature} />
    case 'schedule':
      return <ScheduleScene feature={feature} />
    case 'copilot':
      return <CopilotScene feature={feature} />
  }
}

export function OperationsShowcase() {
  const [activeId, setActiveId] = useState<ShowcaseFeatureId>('attendance')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [manuallyPaused, setManuallyPaused] = useState(false)
  const [interactionPaused, setInteractionPaused] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const activeIndex = SHOWCASE_FEATURES.findIndex((feature) => feature.id === activeId)
  const activeFeature = SHOWCASE_FEATURES[activeIndex] ?? SHOWCASE_FEATURES[0]
  const isPlaying = !manuallyPaused && !interactionPaused && !prefersReducedMotion

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches)
    updatePreference()
    mediaQuery.addEventListener('change', updatePreference)
    return () => mediaQuery.removeEventListener('change', updatePreference)
  }, [])

  useEffect(() => {
    if (!isPlaying) return

    const timer = window.setInterval(() => {
      setElapsedMs((currentElapsed) => {
        const nextElapsed = currentElapsed + TICK_MS
        if (nextElapsed < SEGMENT_MS) return nextElapsed

        setActiveId((currentId) => getAdjacentShowcaseFeature(currentId, 1))
        return 0
      })
    }, TICK_MS)

    return () => window.clearInterval(timer)
  }, [isPlaying])

  const timecode = useMemo(
    () => formatShowcaseTimecode(activeIndex, elapsedMs / 1000),
    [activeIndex, elapsedMs],
  )

  const selectFeature = (id: ShowcaseFeatureId, pause = true) => {
    setActiveId(id)
    setElapsedMs(0)
    if (pause) setInteractionPaused(true)
  }

  const stepFeature = (direction: -1 | 1) => {
    selectFeature(getAdjacentShowcaseFeature(activeId, direction))
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % SHOWCASE_FEATURES.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + SHOWCASE_FEATURES.length) % SHOWCASE_FEATURES.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = SHOWCASE_FEATURES.length - 1
    if (nextIndex === null) return

    event.preventDefault()
    selectFeature(SHOWCASE_FEATURES[nextIndex].id)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <section id="operations-showcase" className={styles.showcaseSection} aria-labelledby="showcase-title">
      <div className={styles.sectionHeader}>
        <p className={styles.eyebrow}><span className={styles.statusDot} aria-hidden="true" />Inside the operator portal</p>
        <h2 id="showcase-title" className={styles.heading}>See a school day run itself.</h2>
        <p className={styles.subtitle}>A live look at the four workflows that turn a busy microschool into one calm, connected operation.</p>
      </div>

      <div
        className={styles.tourShell}
        data-playing={isPlaying ? 'true' : 'false'}
        data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
        onMouseEnter={() => setInteractionPaused(true)}
        onMouseLeave={() => setInteractionPaused(false)}
        onFocusCapture={() => setInteractionPaused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setInteractionPaused(false)
        }}
        onClickCapture={(event) => {
          if ((event.target as HTMLElement).closest('button')) setInteractionPaused(true)
        }}
      >
        <div className={styles.tourTopline}>
          <div className={styles.demoBadge}><span aria-hidden="true" /> Interactive demo</div>
          <p>Hover to pause · Choose any workflow to explore</p>
        </div>

        <div className={styles.tabsNav} role="tablist" aria-label="Doodlepad portal video tour">
          {SHOWCASE_FEATURES.map((feature, index) => {
            const isActive = feature.id === activeId
            const progress = isActive ? (elapsedMs / SEGMENT_MS) * 100 : index < activeIndex ? 100 : 0
            return (
              <button
                key={feature.id}
                ref={(element) => { tabRefs.current[index] = element }}
                id={`showcase-tab-${feature.id}`}
                className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ''}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`showcase-panel-${feature.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectFeature(feature.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span className={styles.tabNumber}>{feature.number}</span>
                <span className={styles.tabCopy}><b>{feature.shortLabel}</b><small>{feature.tabLabel.replace(`${feature.number} `, '')}</small></span>
                <span className={styles.progressTrack} aria-hidden="true"><span style={{ width: `${progress}%` }} /></span>
              </button>
            )
          })}
        </div>

        <div className={styles.browserFrame}>
          <div className={styles.browserChrome}>
            <div className={styles.windowDots} aria-hidden="true"><span /><span /><span /></div>
            <div className={styles.urlBar} aria-label={`Current demo URL: school.doodlepad.ai${activeFeature.route}`}>
              <ShieldCheck size={12} aria-hidden="true" />
              <span>school.doodlepad.ai</span><b>{activeFeature.route}</b>
            </div>
            <div className={styles.browserIdentity}><span className={styles.onlineDot} aria-hidden="true" />Sage Montessori Test <i>Tamzid (Lead Operator)</i></div>
          </div>

          <div className={styles.portalViewport}>
            <PortalSidebar activeLabel={activeFeature.sidebarLabel} />
            <main className={styles.portalMain}>
              {SHOWCASE_FEATURES.map((feature) => (
                <div
                  key={feature.id}
                  id={`showcase-panel-${feature.id}`}
                  role="tabpanel"
                  aria-labelledby={`showcase-tab-${feature.id}`}
                  tabIndex={0}
                  hidden={feature.id !== activeId}
                  className={styles.scenePanel}
                >
                  <PortalScene feature={feature} />
                </div>
              ))}
            </main>
          </div>

          <div className={styles.valueRibbon}>
            <span className={styles.ribbonIcon}><Sparkles size={13} aria-hidden="true" /></span>
            <p><b>{activeFeature.shortLabel}</b>{activeFeature.valueRibbon}</p>
          </div>

          <div className={styles.controlBar}>
            <div className={styles.playbackButtons}>
              <button type="button" aria-label="Previous Module" title="Previous module" onClick={() => stepFeature(-1)}><ArrowLeft size={15} /></button>
              <button
                type="button"
                className={styles.playButton}
                aria-label={isPlaying ? 'Pause video tour' : 'Play video tour'}
                title={isPlaying ? 'Pause video tour' : 'Play video tour'}
                onClick={() => {
                  if (isPlaying) setManuallyPaused(true)
                  else {
                    setManuallyPaused(false)
                    setInteractionPaused(false)
                  }
                }}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button type="button" aria-label="Next Module" title="Next module" onClick={() => stepFeature(1)}><ArrowRight size={15} /></button>
            </div>
            <div className={styles.timecode} aria-live="off"><Clock3 size={13} aria-hidden="true" /><span>{timecode}</span><i>• Video Tour</i></div>
            <div className={styles.controlStatus}><span className={styles.controlPulse} aria-hidden="true" />{prefersReducedMotion ? 'Motion reduced' : isPlaying ? 'Playing' : 'Paused'}</div>
          </div>
        </div>
      </div>
    </section>
  )
}
