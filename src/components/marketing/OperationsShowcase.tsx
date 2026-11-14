'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BadgeCheck,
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

      {/* Interactive Tab Switcher */}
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
              Doodlepad Microschools · Willow Studio OS
            </span>
            <span className={styles.windowBadge}>Live Preview</span>
          </div>

          <div className={styles.mockupBody}>
            {/* Scene 1: Mastery & Living Portfolios */}
            {activeFeature.id === 'portfolios' && activeFeature.portfolioMilestone && (
              <>
                <div className={styles.portfolioHeader}>
                  <div className={styles.studentBadge}>
                    <div className={styles.studentAvatar}>ML</div>
                    <div>
                      <strong>{activeFeature.portfolioMilestone.studentName}</strong>
                      <span>{activeFeature.portfolioMilestone.studioName}</span>
                    </div>
                  </div>
                  <span className={styles.verifiedBadge}>
                    <BadgeCheck size={14} />
                    {activeFeature.portfolioMilestone.statusBadge}
                  </span>
                </div>

                <div className={styles.milestoneCard}>
                  <div className={styles.milestoneMetaRow}>
                    <span className={styles.milestoneTag}>Inquiry Milestone</span>
                    <span className={styles.milestoneTimestamp}>
                      {activeFeature.portfolioMilestone.timestamp}
                    </span>
                  </div>

                  <h4 className={styles.milestoneProjectTitle}>
                    {activeFeature.portfolioMilestone.projectTitle}
                  </h4>

                  <div className={styles.competenciesList}>
                    {activeFeature.portfolioMilestone.competencies.map((comp) => (
                      <span key={comp} className={styles.competencyPill}>
                        {comp}
                      </span>
                    ))}
                  </div>

                  <div className={styles.guideFeedbackBox}>
                    <div className={styles.guideFeedbackHeader}>
                      <span className={styles.guideFeedbackLabel}>Guide Narrative Feedback</span>
                      <span className={styles.guideName}>
                        {activeFeature.portfolioMilestone.guideName}
                      </span>
                    </div>
                    <p className={styles.guideNoteText}>
                      &ldquo;{activeFeature.portfolioMilestone.guideNote}&rdquo;
                    </p>
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>State Portfolio Ready:</strong> 100% Artifact-Backed Evidence
                  </div>
                  <span className={styles.floatingTag}>Mastery Verified</span>
                </div>
              </>
            )}

            {/* Scene 2: Smart Tuition & State Vouchers */}
            {activeFeature.id === 'tuition' && activeFeature.tuitionBreakdown && (
              <>
                <div className={styles.tuitionHeader}>
                  <div>
                    <strong>{activeFeature.tuitionBreakdown.familyName}</strong>
                    <span>{activeFeature.tuitionBreakdown.studentName} · {activeFeature.tuitionBreakdown.billingCycle}</span>
                  </div>
                  <span className={styles.tuitionStatusPill}>
                    <CheckCircle2 size={13} />
                    {activeFeature.tuitionBreakdown.statusBadge}
                  </span>
                </div>

                <div className={styles.tuitionLedgerCard}>
                  <div className={styles.ledgerRow}>
                    <span>Base Monthly Studio Tuition</span>
                    <strong>{activeFeature.tuitionBreakdown.baseTuition}</strong>
                  </div>

                  <div className={`${styles.ledgerRow} ${styles.ledgerDeduction}`}>
                    <span>
                      {activeFeature.tuitionBreakdown.slidingScaleTier}
                    </span>
                    <strong>{activeFeature.tuitionBreakdown.slidingScaleAdjustment}</strong>
                  </div>

                  <div className={`${styles.ledgerRow} ${styles.ledgerCredit}`}>
                    <span>
                      {activeFeature.tuitionBreakdown.voucherProgram}
                    </span>
                    <strong>{activeFeature.tuitionBreakdown.voucherCredit}</strong>
                  </div>

                  <div className={styles.ledgerDivider} />

                  <div className={styles.ledgerTotalRow}>
                    <div>
                      <span className={styles.ledgerTotalLabel}>Net Family Remittance Due</span>
                      <span className={styles.ledgerTotalSubtext}>Direct ACH auto-pay scheduled</span>
                    </div>
                    <span className={styles.ledgerTotalAmount}>
                      {activeFeature.tuitionBreakdown.familyBalanceDue}
                    </span>
                  </div>
                </div>

                <div className={styles.voucherBadgeRow}>
                  <span className={styles.voucherAutoCreditPill}>
                    <ShieldCheck size={13} />
                    Direct Voucher Credit Remitted
                  </span>
                  <span className={styles.splitBillingTag}>
                    Split-Household Ready
                  </span>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>State Voucher Reconciliation:</strong> Reconciled without spreadsheets
                  </div>
                  <span className={styles.floatingTag}>Audit Clean</span>
                </div>
              </>
            )}

            {/* Scene 3: One Calm Home for Families */}
            {activeFeature.id === 'families' && activeFeature.learningStory && (
              <>
                <div className={styles.learningStoryCard}>
                  <div className={styles.storyHeader}>
                    <div>
                      <span className={styles.storyStudioPill}>
                        {activeFeature.learningStory.studioName}
                      </span>
                      <h4 className={styles.storyTitle}>
                        {activeFeature.learningStory.momentTitle}
                      </h4>
                    </div>
                    <span className={styles.storyGuideTag}>
                      {activeFeature.learningStory.guideName}
                    </span>
                  </div>

                  <div className={styles.simulatedPhotoBox}>
                    <div className={styles.photoSimInner}>
                      <span className={styles.photoCaptionBadge}>
                        Photo Moment · {activeFeature.learningStory.photoAlt}
                      </span>
                    </div>
                    <p className={styles.photoCaption}>
                      {activeFeature.learningStory.caption}
                    </p>
                  </div>

                  <div className={styles.storyReactionsBar}>
                    <span className={styles.reactionPill}>
                      <Heart size={13} className={styles.heartIcon} />
                      {activeFeature.learningStory.reactions.hearts} Loves
                    </span>
                    <span className={styles.reactionPill}>
                      <Smile size={13} className={styles.smileIcon} />
                      {activeFeature.learningStory.reactions.highFives} High Fives
                    </span>
                    <span className={styles.reactionPillMuted}>
                      <MessageSquare size={13} />
                      {activeFeature.learningStory.reactions.comments} Comments
                    </span>
                  </div>

                  <div className={styles.directChatSnippet}>
                    <div className={styles.parentBubble}>
                      <span className={styles.chatAuthor}>
                        {activeFeature.learningStory.directMessage.parentName}
                      </span>
                      <p>&ldquo;{activeFeature.learningStory.directMessage.parentMessage}&rdquo;</p>
                    </div>
                    <div className={styles.guideReplyBubble}>
                      <span className={styles.chatAuthor}>
                        {activeFeature.learningStory.directMessage.guideName}
                      </span>
                      <p>&ldquo;{activeFeature.learningStory.directMessage.guideReply}&rdquo;</p>
                    </div>
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Zero Parent App Fatigue:</strong> 1 calm feed replacing 5 logins
                  </div>
                  <span className={styles.floatingTag}>Connected</span>
                </div>
              </>
            )}

            {/* Scene 4: Autonomous AI School Copilot */}
            {activeFeature.id === 'copilot' && activeFeature.copilotConversation && (
              <>
                <div className={styles.copilotChatContainer}>
                  <div className={styles.copilotHeader}>
                    <div className={styles.copilotIdentity}>
                      <div className={styles.copilotBotAvatar}>
                        <Bot size={16} />
                      </div>
                      <div>
                        <strong>Doodlepad School Copilot</strong>
                        <span>{activeFeature.copilotConversation.studioScope}</span>
                      </div>
                    </div>
                    <span className={styles.copilotStatusPill}>
                      <span className={styles.liveDot} /> Context-Aware
                    </span>
                  </div>

                  <div className={styles.chatStream}>
                    <div className={styles.userMessageBubble}>
                      <span className={styles.bubbleAuthor}>Microschool Operator</span>
                      <p>{activeFeature.copilotConversation.operatorPrompt}</p>
                    </div>

                    <div className={styles.copilotResponseBubble}>
                      <span className={styles.bubbleAuthor}>
                        <Bot size={12} /> AI Co-Director
                      </span>
                      <p>{activeFeature.copilotConversation.copilotResponse}</p>
                      
                      <div className={styles.copilotActionRow}>
                        <Link
                          href={activeFeature.copilotConversation.actionPillHref}
                          className={styles.copilotActionPill}
                        >
                          <Send size={12} />
                          <span>{activeFeature.copilotConversation.actionPillLabel}</span>
                        </Link>
                        <span className={styles.suggestedNote}>
                          {activeFeature.copilotConversation.suggestedAction}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={styles.floatingMicroCard}>
                  <div>
                    <strong>Operational Intelligence:</strong> Conversational inquiry planning & compliance
                  </div>
                  <span className={styles.floatingTag}>Autonomous</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Feature Detail & Action Highlights Card */}
        <div className={styles.detailsCard}>
          <div>
            <div className={styles.featureEyebrowRow}>
              <span className={styles.featureEyebrow}>{activeFeature.eyebrow}</span>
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

            {activeFeature.foundationalNote && (
              <div className={styles.foundationalCheck}>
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
