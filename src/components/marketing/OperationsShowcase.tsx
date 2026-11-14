'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Heart,
  MessageSquare,
  Receipt,
  Send,
  ShieldCheck,
  Smile,
  Users,
} from 'lucide-react'
import {
  SHOWCASE_FEATURES,
  type ShowcaseFeatureId,
} from '@/lib/marketing-showcase'
import styles from './OperationsShowcase.module.css'

const ICON_MAP = {
  BookOpen,
  Receipt,
  Users,
  Bot,
}

export function OperationsShowcase() {
  const [activeId, setActiveId] = useState<ShowcaseFeatureId>('portfolios')
  const [isPaused, setIsPaused] = useState<boolean>(false)

  // Subtle cycle every 6s when not hovered or focused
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
          FOUR PILLARS OF MODERN MICROSCHOOLS
        </p>
        <h2 id="showcase-title" className={styles.heading}>
          Built for why founders start schools.
          <br />
          And what parents actually care about.
        </h2>
        <p className={styles.subtitle}>
          Attendance is just a small table-stakes utility. Doodlepad elevates the four real
          pillars that microschool operators and families value most: living student portfolios,
          smart voucher billing, one calm family home, and an autonomous AI co-director.
        </p>
      </div>

      {/* Streamlined Tab Switcher: No nested icon boxes or duplicate pill badges */}
      <div
        className={styles.tabsNav}
        role="tablist"
        aria-label="Four Pillars of Modern Microschools"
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
              <Icon size={16} className={styles.tabIcon} aria-hidden="true" />
              <span>{feature.tabLabel}</span>
            </button>
          )
        })}
      </div>

      {/* Stage Area: Framed Preview + Feature Detail Card */}
      <div
        id={`panel-${activeFeature.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeFeature.id}`}
        className={styles.stageGrid}
      >
        {/* Crisp, Minimal Preview Framing (Zero Faux OS Chrome) */}
        <div className={styles.mockupContainer}>
          <div className={styles.mockupBody}>
            {/* Scene 1: Mastery & Living Portfolios */}
            {activeFeature.id === 'portfolios' && activeFeature.portfolioMilestone && (
              <div className="flex flex-col gap-4">
                {/* Clean unboxed student header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                      ML
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 leading-tight">
                        {activeFeature.portfolioMilestone.studentName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {activeFeature.portfolioMilestone.studioName}
                      </div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 size={13} className="text-emerald-500" />
                    <span>{activeFeature.portfolioMilestone.statusBadge}</span>
                  </div>
                </div>

                {/* Milestone details (no nested milestoneCard) */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                    <span className="uppercase tracking-wider font-semibold text-slate-500">
                      Inquiry Milestone
                    </span>
                    <span>{activeFeature.portfolioMilestone.timestamp}</span>
                  </div>

                  <h4 className="text-base font-bold text-slate-900 tracking-tight">
                    {activeFeature.portfolioMilestone.projectTitle}
                  </h4>

                  {/* Competency tags (no pill badges, clean subtle text with separator) */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 mt-1">
                    {activeFeature.portfolioMilestone.competencies.map((comp, idx) => (
                      <span key={comp} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="text-slate-300" aria-hidden="true">•</span>}
                        <span className="font-medium text-slate-700">{comp}</span>
                      </span>
                    ))}
                  </div>

                  {/* Guide feedback (no nested guideFeedbackBox, hairline divider) */}
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                      <span className="font-semibold text-slate-500 uppercase tracking-wider">
                        Guide Narrative Feedback
                      </span>
                      <span>{activeFeature.portfolioMilestone.guideName}</span>
                    </div>
                    <p className="text-xs text-slate-700 italic leading-relaxed">
                      &ldquo;{activeFeature.portfolioMilestone.guideNote}&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 2: Smart Tuition & State Vouchers */}
            {activeFeature.id === 'tuition' && activeFeature.tuitionBreakdown && (
              <div className="flex flex-col gap-4">
                {/* Clean unboxed family header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-sm font-bold text-slate-900 leading-tight">
                      {activeFeature.tuitionBreakdown.familyName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {activeFeature.tuitionBreakdown.studentName} · {activeFeature.tuitionBreakdown.billingCycle}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>{activeFeature.tuitionBreakdown.statusBadge}</span>
                  </div>
                </div>

                {/* Ledger items (no nested tuitionLedgerCard) */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Base Monthly Studio Tuition</span>
                    <span className="font-semibold text-slate-900">
                      {activeFeature.tuitionBreakdown.baseTuition}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-emerald-700">
                    <span>{activeFeature.tuitionBreakdown.slidingScaleTier}</span>
                    <span className="font-semibold">
                      {activeFeature.tuitionBreakdown.slidingScaleAdjustment}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-blue-700">
                    <span>{activeFeature.tuitionBreakdown.voucherProgram}</span>
                    <span className="font-semibold">
                      {activeFeature.tuitionBreakdown.voucherCredit}
                    </span>
                  </div>

                  <div className="my-1 border-t border-slate-200" />

                  <div className="flex justify-between items-end pt-1">
                    <div>
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        Net Family Remittance Due
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        Direct ACH auto-pay scheduled
                      </div>
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 tracking-tight">
                      {activeFeature.tuitionBreakdown.familyBalanceDue}
                    </div>
                  </div>

                  {/* Clean text tags (no pill badges) */}
                  <div className="mt-2 pt-3 border-t border-slate-100 flex items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                      <ShieldCheck size={13} className="text-emerald-600" />
                      Direct Voucher Credit Remitted
                    </span>
                    <span className="text-slate-300">•</span>
                    <span>Split-Household Ready</span>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 3: One Calm Home for Families */}
            {activeFeature.id === 'families' && activeFeature.learningStory && (
              <div className="flex flex-col gap-3">
                {/* Story header (no nested card) */}
                <div className="flex items-start justify-between pb-2 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
                      {activeFeature.learningStory.studioName}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
                      {activeFeature.learningStory.momentTitle}
                    </h4>
                  </div>
                  <span className="text-xs text-slate-400">
                    {activeFeature.learningStory.guideName}
                  </span>
                </div>

                {/* Photo moment & caption (clean editorial presentation) */}
                <div className="text-xs text-slate-700 leading-relaxed">
                  <p>{activeFeature.learningStory.caption}</p>
                </div>

                {/* Subtle reaction counts (no pill buttons) */}
                <div className="flex items-center gap-4 pt-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 font-medium text-rose-600">
                    <Heart size={13} /> {activeFeature.learningStory.reactions.hearts} Loves
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-amber-600">
                    <Smile size={13} /> {activeFeature.learningStory.reactions.highFives} High Fives
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-400 ml-auto">
                    <MessageSquare size={13} /> {activeFeature.learningStory.reactions.comments} Comments
                  </span>
                </div>

                {/* Direct guide chat snippet (hairline divider, clean typography) */}
                <div className="mt-1 pt-3 border-t border-slate-100 flex flex-col gap-2">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                      {activeFeature.learningStory.directMessage.parentName}
                    </span>
                    <p className="text-slate-700 mt-0.5">
                      &ldquo;{activeFeature.learningStory.directMessage.parentMessage}&rdquo;
                    </p>
                  </div>
                  <div className="text-xs pl-2.5 border-l-2 border-emerald-500">
                    <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                      {activeFeature.learningStory.directMessage.guideName}
                    </span>
                    <p className="text-slate-700 mt-0.5">
                      &ldquo;{activeFeature.learningStory.directMessage.guideReply}&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 4: Autonomous AI School Copilot */}
            {activeFeature.id === 'copilot' && activeFeature.copilotConversation && (
              <div className="flex flex-col gap-3">
                {/* Clean unboxed Copilot header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center">
                      <Bot size={15} />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 leading-tight">
                        Doodlepad School Copilot
                      </div>
                      <div className="text-xs text-slate-500">
                        {activeFeature.copilotConversation.studioScope}
                      </div>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Context-Aware</span>
                  </div>
                </div>

                {/* Seamless stream with subtle divider rules (border-slate-100), no thick bubble boxes */}
                <div className="flex flex-col gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      Microschool Operator
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed mt-1">
                      {activeFeature.copilotConversation.operatorPrompt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <div className="text-xs font-semibold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Bot size={13} />
                      <span>AI Co-Director</span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed mt-1">
                      {activeFeature.copilotConversation.copilotResponse}
                    </p>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-3 flex-wrap">
                      <Link
                        href={activeFeature.copilotConversation.actionPillHref}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 px-3 py-1.5 rounded-md transition-colors"
                      >
                        <Send size={12} />
                        <span>{activeFeature.copilotConversation.actionPillLabel}</span>
                      </Link>
                      <span className="text-xs text-slate-500">
                        {activeFeature.copilotConversation.suggestedAction}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Feature Detail & Action Highlights Card */}
        <div className={styles.detailsCard}>
          <div>
            {/* Single, elegant typographic overline: NO duplicate pill badge */}
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              {activeFeature.eyebrow}
            </div>

            <h3 className={styles.featureTitle}>{activeFeature.title}</h3>
            <p className={styles.featureSubtitle}>{activeFeature.subtitle}</p>

            {/* Naked Metrics: Zero Box-in-Box */}
            <div className="my-6">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {activeFeature.metric.label}
              </div>
              <div className="text-4xl sm:text-5xl font-extrabold text-[#0F172A] tracking-tight my-1">
                {activeFeature.metric.value}
              </div>
              <div className="text-sm text-slate-600 leading-snug">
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

            {activeFeature.foundationalNote && (
              <div className={styles.foundationalNote}>
                <ShieldCheck size={14} className={styles.foundationalIcon} />
                <span>{activeFeature.foundationalNote}</span>
              </div>
            )}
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
