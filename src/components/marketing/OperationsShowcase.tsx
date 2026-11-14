'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Command,
  Download,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react'
import {
  SHOWCASE_FEATURES,
  type ShowcaseFeatureId,
} from '@/lib/marketing-showcase'
import styles from './OperationsShowcase.module.css'

const ICON_MAP = {
  ClipboardCheck,
  Clock,
  ShieldCheck,
  Command,
}

export function OperationsShowcase() {
  const [activeId, setActiveId] = useState<ShowcaseFeatureId>('door_attendance')
  const [isPaused, setIsPaused] = useState<boolean>(false)

  // Automated subtle cycle every 6s when not hovered or focused
  useEffect(() => {
    if (isPaused) return

    const timer = setInterval(() => {
      setActiveId((currentId) => {
        const currentIndex = SHOWCASE_FEATURES.findIndex((f) => f.id === currentId)
        const nextIndex = (currentIndex + 1) % SHOWCASE_FEATURES.length
        return SHOWCASE_FEATURES[nextIndex].id
      })
    }, 6000)

    return () => clearInterval(timer)
  }, [isPaused])

  const activeFeature =
    SHOWCASE_FEATURES.find((f) => f.id === activeId) ?? SHOWCASE_FEATURES[0]

  return (
    <section
      id="operations-showcase"
      className={styles.showcaseSection}
      aria-labelledby="showcase-title"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      <div className={styles.sectionHeader}>
        <p className={styles.eyebrow}>
          <span className={styles.statusDot} aria-hidden="true" />
          OPERATIONAL SUPERPOWERS
        </p>
        <h2 id="showcase-title" className={styles.heading}>
          Built for the real school day.
          <br />
          From door check-in to payroll.
        </h2>
        <p className={styles.subtitle}>
          Experience the microschool operating system designed for small teams who
          need door-tablet speed, safety licensing compliance, and zero
          administrative chaos.
        </p>
      </div>

      {/* Interactive Tab Switcher */}
      <div
        className={styles.tabsNav}
        role="tablist"
        aria-label="Microschool Operational Superpowers"
      >
        {SHOWCASE_FEATURES.map((feature) => {
          const Icon = ICON_MAP[feature.tabIcon]
          const isActive = feature.id === activeId

          return (
            <button
              key={feature.id}
              role="tab"
              id={`tab-${feature.id}`}
              aria-selected={isActive}
              aria-controls={`panel-${feature.id}`}
              className={`${styles.tabButton} ${
                isActive ? styles.tabButtonActive : ''
              }`}
              onClick={() => setActiveId(feature.id)}
            >
              <div className={styles.tabIconWrapper}>
                <Icon size={18} aria-hidden="true" />
              </div>
              <div className={styles.tabText}>
                <span>{feature.tabLabel}</span>
                <span className={styles.tabBadge}>{feature.badge}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Stage Area: UI Mockup + Feature Detail Card */}
      <div
        id={`panel-${activeFeature.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeFeature.id}`}
        className={styles.stageGrid}
      >
        {/* Animated High-Fidelity UI Mockup Card */}
        <div className={styles.mockupContainer}>
          <div className={styles.mockupWindowBar}>
            <span className={styles.windowDots} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className={styles.windowTitle}>
              Doodlepad Microschools · Willow Studio Kiosk
            </span>
            <span className={styles.windowBadge}>Live Preview</span>
          </div>

          <div className={styles.mockupBody}>
            {/* Mockup variant 1: Door Attendance */}
            {activeFeature.id === 'door_attendance' && (
              <>
                <div className={styles.kioskHeader}>
                  <div>
                    <strong>Lobby Door Kiosk · iPad Pro</strong>
                    <span>Today · 08:48 AM</span>
                  </div>
                  <span className={styles.liveIndicator}>
                    <span className={styles.liveDot} /> Door Tablet Active
                  </span>
                </div>

                <div className={styles.presenceCard}>
                  <div className={styles.presenceRow}>
                    <span className={styles.presenceLabel}>Live Presence Headcount</span>
                    <span className={styles.presenceCount}>
                      28 <small>/ 32 on site (88%)</small>
                    </span>
                  </div>
                  <div className={styles.progressBarTrack}>
                    <div
                      className={styles.progressBarFill}
                      style={{ width: '88%' }}
                    />
                  </div>
                  <div className={styles.presenceSubStats}>
                    <span>28 Checked In Now</span>
                    <span>4 Expected</span>
                    <span>0 Unexcused</span>
                  </div>
                </div>

                <div className={styles.kioskPillsRow}>
                  <span className={styles.pillPrimary}>
                    <CheckCircle2 size={13} />
                    {activeFeature.checkInPill ?? 'Rapid 1-Tap Check-In'}
                  </span>
                  <span className={styles.pillAlert}>
                    <ShieldCheck size={13} />
                    {activeFeature.emergencyRollCallBadge ??
                      'Emergency Roll Call Ready'}
                  </span>
                </div>

                <div className={styles.rosterPreview}>
                  <div className={styles.rosterHeader}>Recent Door Arrivals</div>
                  <div className={styles.rosterItem}>
                    <strong>Maya Lin</strong>
                    <span>08:42 AM · Checked in by Mom</span>
                    <span className={styles.rosterTag}>Present</span>
                  </div>
                  <div className={styles.rosterItem}>
                    <strong>Leo Chen</strong>
                    <span>08:45 AM · Checked in by Dad</span>
                    <span className={styles.rosterTag}>Present</span>
                  </div>
                  <div className={styles.rosterItem}>
                    <strong>Amina Hayes</strong>
                    <span>08:46 AM · Checked in by Mom</span>
                    <span className={styles.rosterTag}>Present</span>
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Evacuation Headcount:</strong> 28 Students · 4 Guides
                  </div>
                  <span className={styles.floatingTag}>100% Accounted</span>
                </div>
              </>
            )}

            {/* Mockup variant 2: Staff Time Clock & Payroll */}
            {activeFeature.id === 'staff_payroll' && (
              <>
                <div className={styles.activeShiftBox}>
                  <div className={styles.guideInfo}>
                    <strong>{activeFeature.activeGuideShift?.name}</strong>
                    <span>{activeFeature.activeGuideShift?.role}</span>
                  </div>
                  <span className={styles.activeClockBadge}>
                    <Clock size={13} />
                    {activeFeature.activeGuideShift?.status} ·{' '}
                    {activeFeature.activeGuideShift?.elapsed}
                  </span>
                </div>

                <div className={styles.overtimeBanner}>
                  <AlertCircle size={16} />
                  <div>
                    <strong>Overtime Warning: </strong>
                    {activeFeature.overtimeAlert?.staffName} logged{' '}
                    {activeFeature.overtimeAlert?.hours} (Cap:{' '}
                    {activeFeature.overtimeAlert?.threshold})
                  </div>
                </div>

                <div className={styles.auditSummaryRow}>
                  <div className={styles.auditCard}>
                    <span>Pre-Payroll Audit</span>
                    <strong>Audit Clear</strong>
                  </div>
                  <div className={styles.auditCard}>
                    <span>Pay Period #22</span>
                    <strong>154.5 Total Hours</strong>
                  </div>
                </div>

                <div className={styles.exportPillsContainer}>
                  <div className={styles.exportPillsLabel}>
                    1-Click Payroll Sync Ready
                  </div>
                  <div className={styles.exportPillsFlex}>
                    {activeFeature.exportPills?.map((pill) => (
                      <span key={pill} className={styles.exportPill}>
                        <Download size={11} />
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Audit Status:</strong> 0 unclosed shifts · No pay gaps
                  </div>
                  <span className={styles.floatingTag}>Payroll Ready</span>
                </div>
              </>
            )}

            {/* Mockup variant 3: Household 360 & Authorized Pickup */}
            {activeFeature.id === 'pickup_security' && (
              <>
                <div className={styles.householdCard}>
                  <div className={styles.studentRow}>
                    <div className={styles.avatarInitial}>JH</div>
                    <div className={styles.studentMeta}>
                      <strong>Julian Hayes</strong>
                      <span>Primary Studio · Willow Studio</span>
                    </div>
                  </div>

                  <div className={styles.guardianSection}>
                    <div className={styles.primaryGuardianBox}>
                      <span>
                        <strong>Rebecca Hayes</strong> (Mother)
                      </span>
                      <span>(555) 234-8901 · Primary Contact</span>
                    </div>

                    <div className={styles.secondaryGuardianCard}>
                      <div className={styles.secondaryHeader}>
                        <strong>
                          <ShieldCheck size={16} />
                          {activeFeature.oneTapPhoneLink?.name ??
                            'David Hayes (Uncle)'}
                        </strong>
                        <span className={styles.shieldPill}>
                          Authorized Pickup
                        </span>
                      </div>
                      <div className={styles.secondaryActionRow}>
                        <span>Verified photo ID on file</span>
                        {activeFeature.oneTapPhoneLink && (
                          <a
                            href={activeFeature.oneTapPhoneLink.href}
                            className={styles.phoneTapBtn}
                          >
                            <Phone size={12} />
                            {activeFeature.oneTapPhoneLink.phone}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className={styles.emergencyMeterNote}>
                      <span>Emergency Contacts: 3 on file</span>
                      <span>Medical Alert: Asthma Inhaler in Studio</span>
                    </div>
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Door Identification:</strong> Secondary Guardian Verified
                  </div>
                  <span className={styles.floatingTag}>Licensing Safe</span>
                </div>
              </>
            )}

            {/* Mockup variant 4: Command Center & Real-Time Rhythm */}
            {activeFeature.id === 'command_center' && (
              <>
                <div className={styles.commandPaletteBox}>
                  <div className={styles.phasePulseBanner}>
                    <span className={styles.statusDot} />
                    <span>
                      <strong>Active Rhythm: {activeFeature.activePhase}</strong> ·{' '}
                      {activeFeature.phaseDetail}
                    </span>
                  </div>

                  <div className={styles.commandInputBox}>
                    <Search size={15} color="#64748b" />
                    <span className={styles.commandInputText}>
                      Emergency Roll Call
                    </span>
                    <span className={styles.commandKShortcut}>Cmd + K</span>
                  </div>

                  <div className={styles.commandResultsList}>
                    {activeFeature.cmdKSearchItems?.map((item, idx) => (
                      <div
                        key={item.title}
                        className={`${styles.commandResultItem} ${
                          idx === 0 ? styles.commandResultActive : ''
                        }`}
                      >
                        <div>
                          <span className={styles.commandResultTitle}>
                            {item.title}
                          </span>
                          <span className={styles.commandResultCategory}>
                            {item.category}
                          </span>
                        </div>
                        <span className={styles.commandKeyPill}>
                          {item.shortcut}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Keyboard Nav:</strong> Zero-click navigation everywhere
                  </div>
                  <span className={styles.floatingTag}>Spotlight Fast</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Feature Detail & Action Highlights Card */}
        <div className={styles.detailsCard}>
          <div>
            <div className={styles.featureEyebrowRow}>
              <span className={styles.featureBadge}>{activeFeature.badge}</span>
            </div>

            <h3 className={styles.featureTitle}>{activeFeature.title}</h3>
            <p className={styles.featureSubtitle}>{activeFeature.subtitle}</p>

            <div className={styles.metricBox}>
              <div className={styles.metricBoxLabel}>
                {activeFeature.metric.label}
              </div>
              <div className={styles.metricBoxValue}>
                {activeFeature.metric.value}
              </div>
              <div className={styles.metricBoxSubtext}>
                {activeFeature.metric.subtext}
              </div>
            </div>

            <ul className={styles.bulletsList}>
              {activeFeature.bullets.map((bullet) => (
                <li key={bullet} className={styles.bulletItem}>
                  <CheckCircle2 size={16} className={styles.bulletIcon} />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.detailsActionRow}>
            <Link
              href={activeFeature.actionPill.href}
              className={styles.actionButton}
            >
              <span>{activeFeature.actionPill.label}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>

            <div
              className={styles.cycleIndicators}
              aria-label="Feature cycle progress"
            >
              {SHOWCASE_FEATURES.map((feat) => (
                <span
                  key={feat.id}
                  onClick={() => setActiveId(feat.id)}
                  className={`${styles.cycleDot} ${
                    feat.id === activeId ? styles.cycleDotActive : ''
                  }`}
                  title={feat.tabLabel}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
