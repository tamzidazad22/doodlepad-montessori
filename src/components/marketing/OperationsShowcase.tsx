'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Heart,
  MessageSquare,
  Send,
  ShieldCheck,
  Smile,
} from 'lucide-react'
import {
  SHOWCASE_FEATURES,
  type ShowcaseFeatureId,
} from '@/lib/marketing-showcase'
import styles from './OperationsShowcase.module.css'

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

      {/* Numbered Editorial Tabs: Tactile Editorial Design */}
      <div
        className={styles.tabsNav}
        role="tablist"
        aria-label="Four Pillars of Modern Microschools"
      >
        {SHOWCASE_FEATURES.map((feature, idx) => {
          const isActive = feature.id === activeId
          const indexNum = String(idx + 1).padStart(2, '0')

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
              <div className="flex items-center justify-center">
                <span
                  className={`font-serif font-bold mr-2 text-sm transition-colors ${
                    isActive ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {indexNum}
                </span>
                <span
                  className={`text-[13px] md:text-sm tracking-tight ${
                    isActive ? 'font-bold text-slate-900' : 'font-medium text-slate-600'
                  }`}
                >
                  {feature.tabLabel}
                </span>
              </div>
              <div
                className={`h-[3px] rounded-full mt-1 transition-all duration-200 ${
                  isActive ? 'bg-emerald-500 w-full' : 'bg-transparent w-full'
                }`}
                aria-hidden="true"
              />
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
        {/* Crisp, Minimal Preview Framing */}
        <div className={styles.mockupContainer}>
          <div className={styles.mockupBody}>
            {/* Scene 1: Living Portfolios Card (Direct fix for user's screenshot) */}
            {activeFeature.id === 'portfolios' && activeFeature.portfolioMilestone && (
              <div className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4">
                {/* Top Studio Header Bar */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                    <span>Studio Beta (Ages 9–12) • Living Portfolio Review</span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Spring Term 2026
                  </span>
                </div>

                {/* Author Shelf */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] border border-slate-900 bg-slate-900 text-white font-extrabold flex items-center justify-center shrink-0 text-sm">
                      ML
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-900 leading-tight">
                        {activeFeature.portfolioMilestone.studentName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeFeature.portfolioMilestone.studioName}
                      </div>
                    </div>
                  </div>
                  <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs">
                    <CheckCircle2 size={12} className="text-emerald-600" />
                    <span>{activeFeature.portfolioMilestone.statusBadge}</span>
                  </div>
                </div>

                {/* Inquiry Milestone Block: Single-depth structured card */}
                <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">
                      INQUIRY MILESTONE
                    </span>
                    <span className="text-slate-400">
                      {activeFeature.portfolioMilestone.timestamp}
                    </span>
                  </div>

                  <h4 className="text-base font-bold text-slate-900 tracking-tight">
                    {activeFeature.portfolioMilestone.projectTitle}
                  </h4>

                  {/* Competency Tags: Framed tactile tags */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {activeFeature.portfolioMilestone.competencies.map((comp) => (
                      <span
                        key={comp}
                        className="inline-flex items-center rounded-[6px] border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 shadow-2xs"
                      >
                        {comp}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Guide Narrative Feedback: Editorial quote callout with subtle left accent */}
                <div className="border-l-2 border-emerald-500 bg-white p-3.5 rounded-r-[8px] border-y border-r border-slate-100 shadow-2xs">
                  <div className="text-xs font-semibold text-slate-500 mb-1">
                    {activeFeature.portfolioMilestone.guideName}
                  </div>
                  <p className="text-xs text-slate-700 italic leading-relaxed">
                    &ldquo;{activeFeature.portfolioMilestone.guideNote}&rdquo;
                  </p>
                </div>

                {/* Evidence & Artifacts Attachment Bar */}
                <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <span>Evidence &amp; Artifacts</span>
                    <span className="text-emerald-700 font-semibold lowercase">100% artifact-backed</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
                      <span>📐 Passive Solar Drafting (CAD)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
                      <span>📊 Thermal R-Value Analysis (PDF)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
                      <span>🎥 3-Min Student Defense (Video)</span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Scene 2: Smart Tuition & State Vouchers */}
            {activeFeature.id === 'tuition' && activeFeature.tuitionBreakdown && (
              <div className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4">
                {/* Author / Family Shelf */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] border border-slate-900 bg-slate-900 text-white font-extrabold flex items-center justify-center shrink-0 text-sm">
                      VF
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-900 leading-tight">
                        {activeFeature.tuitionBreakdown.familyName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeFeature.tuitionBreakdown.studentName}
                      </div>
                    </div>
                  </div>
                  <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs">
                    <CheckCircle2 size={12} className="text-emerald-600" />
                    <span>{activeFeature.tuitionBreakdown.statusBadge}</span>
                  </div>
                </div>

                {/* Structured Ledger Card */}
                <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-0.5">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">
                      TUITION & STATE VOUCHER LEDGER
                    </span>
                    <span className="text-slate-500 font-semibold">
                      {activeFeature.tuitionBreakdown.billingCycle}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-600">
                    <span>Base Monthly Studio Tuition</span>
                    <span className="font-bold text-slate-900">
                      {activeFeature.tuitionBreakdown.baseTuition}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-emerald-700">
                    <span className="font-medium">
                      {activeFeature.tuitionBreakdown.slidingScaleTier}
                    </span>
                    <span className="font-bold">
                      {activeFeature.tuitionBreakdown.slidingScaleAdjustment}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-blue-700">
                    <span className="font-medium">
                      {activeFeature.tuitionBreakdown.voucherProgram}
                    </span>
                    <span className="font-bold">
                      {activeFeature.tuitionBreakdown.voucherCredit}
                    </span>
                  </div>

                  <div className="border-t border-slate-200 my-1" />

                  <div className="flex justify-between items-end pt-0.5">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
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
                </div>

                {/* Remittance Verification & Tactile Action */}
                <div className="border-l-2 border-emerald-500 bg-white p-3.5 rounded-r-[8px] border-y border-r border-slate-100 shadow-2xs flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-900">Direct Voucher Remitted</span>
                      <span className="text-slate-300 mx-2">•</span>
                      <span className="text-slate-500 font-medium">Split-Household Ready</span>
                    </div>
                  </div>
                  <Link
                    href="/pricing"
                    className="inline-flex items-center gap-1.5 border-2 border-[var(--navy)] rounded-[7px] px-3 py-1.5 text-xs font-bold text-[var(--navy)] bg-white hover:bg-slate-50 transition-colors shadow-2xs"
                  >
                    <span>View Split Ledger</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Scene 3: One Calm Home for Families */}
            {activeFeature.id === 'families' && activeFeature.learningStory && (
              <div className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4">
                {/* Story Shelf */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] border border-slate-900 bg-slate-900 text-white font-extrabold flex items-center justify-center shrink-0 text-sm">
                      UI
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-900 leading-tight">
                        {activeFeature.learningStory.momentTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeFeature.learningStory.studioName}
                      </div>
                    </div>
                  </div>
                  <div className="border border-blue-200 bg-blue-50 text-blue-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs">
                    <span>Studio Story</span>
                  </div>
                </div>

                {/* Photo / Story Moment Block */}
                <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-0.5">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">
                      STUDIO LEARNING STORY
                    </span>
                    <span className="text-slate-500 font-medium">
                      {activeFeature.learningStory.guideName}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    &ldquo;{activeFeature.learningStory.caption}&rdquo;
                  </p>

                  {/* Framed tactile reactions */}
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 shadow-2xs">
                      <Heart size={13} /> {activeFeature.learningStory.reactions.hearts} Loves
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-amber-600 shadow-2xs">
                      <Smile size={13} /> {activeFeature.learningStory.reactions.highFives} High Fives
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-2xs ml-auto">
                      <MessageSquare size={13} /> {activeFeature.learningStory.reactions.comments} Comments
                    </span>
                  </div>
                </div>

                {/* Direct Guide Chat Snippet Callout */}
                <div className="border-l-2 border-emerald-500 bg-white p-3.5 rounded-r-[8px] border-y border-r border-slate-100 shadow-2xs flex flex-col gap-2">
                  <div className="text-xs">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px]">
                      {activeFeature.learningStory.directMessage.parentName}
                    </span>
                    <p className="text-slate-700 mt-0.5">
                      &ldquo;{activeFeature.learningStory.directMessage.parentMessage}&rdquo;
                    </p>
                  </div>
                  <div className="text-xs pl-2.5 border-l-2 border-emerald-400 mt-0.5">
                    <span className="font-bold text-emerald-800 uppercase tracking-wider text-[11px]">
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
              <div className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4">
                {/* Copilot Shelf */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] border border-slate-900 bg-slate-900 text-emerald-400 font-extrabold flex items-center justify-center shrink-0">
                      <Bot size={18} />
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-900 leading-tight">
                        Doodlepad School Copilot
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeFeature.copilotConversation.studioScope}
                      </div>
                    </div>
                  </div>
                  <div className="border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Context-Aware</span>
                  </div>
                </div>

                {/* Operator Prompt & Copilot Response Block */}
                <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-3">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Microschool Operator Prompt
                    </div>
                    <p className="text-xs font-semibold text-slate-800 leading-relaxed mt-1">
                      &ldquo;{activeFeature.copilotConversation.operatorPrompt}&rdquo;
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/80">
                    <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Bot size={13} />
                      <span>AI Co-Director Recommendation</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed mt-1">
                      {activeFeature.copilotConversation.copilotResponse}
                    </p>
                  </div>
                </div>

                {/* Guide Action Callout with Tactile Button */}
                <div className="border-l-2 border-emerald-500 bg-white p-3.5 rounded-r-[8px] border-y border-r border-slate-100 shadow-2xs flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Suggested Action
                    </div>
                    <p className="text-xs text-slate-700 font-medium mt-0.5">
                      {activeFeature.copilotConversation.suggestedAction}
                    </p>
                  </div>

                  <Link
                    href={activeFeature.copilotConversation.actionPillHref}
                    className="inline-flex items-center gap-1.5 border-2 border-[var(--navy)] bg-[var(--navy)] text-white hover:bg-slate-800 px-3.5 py-1.5 rounded-[7px] text-xs font-bold transition-colors shadow-2xs"
                  >
                    <Send size={12} />
                    <span>{activeFeature.copilotConversation.actionPillLabel}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Feature Detail & Action Highlights Card */}
        <div className={styles.detailsCard}>
          <div>
            {/* Single, elegant typographic overline */}
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              {activeFeature.eyebrow}
            </div>

            <h3 className={styles.featureTitle}>{activeFeature.title}</h3>
            <p className={styles.featureSubtitle}>{activeFeature.subtitle}</p>

            {/* Metric Box with large display number */}
            <div className="rounded-[10px] border border-slate-200 bg-slate-50/80 p-4 my-5 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {activeFeature.metric.label}
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight my-1.5">
                {activeFeature.metric.value}
              </div>
              <div className="text-xs text-slate-600 leading-snug">
                {activeFeature.metric.subtext}
              </div>
            </div>

            {/* Crisp bullet checks */}
            <ul className={styles.bulletsList}>
              {activeFeature.bullets.map((bullet) => {
                const colonIndex = bullet.indexOf(':')
                const title = colonIndex !== -1 ? bullet.slice(0, colonIndex) : null
                const desc = colonIndex !== -1 ? bullet.slice(colonIndex + 1) : bullet

                return (
                  <li key={bullet} className={styles.bulletItem}>
                    <CheckCircle2 size={16} className={styles.bulletIcon} />
                    <span>
                      {title ? (
                        <strong className="font-bold text-slate-900">{title}:</strong>
                      ) : null}
                      {desc}
                    </span>
                  </li>
                )
              })}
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
              className="inline-flex items-center gap-2 bg-[var(--navy)] text-white border-2 border-[var(--navy)] rounded-[7px] px-5 py-2.5 text-xs font-bold hover:bg-slate-800 transition-colors shadow-2xs"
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
