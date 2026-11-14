export type ShowcaseFeatureId =
  | 'portfolios'
  | 'tuition'
  | 'families'
  | 'copilot'

export interface ShowcaseMetric {
  label: string
  value: string
  subtext: string
}

export interface ShowcaseActionPill {
  label: string
  href: string
}

export interface PortfolioMilestone {
  studentName: string
  studioName: string
  projectTitle: string
  guideNote: string
  guideName: string
  statusBadge: string
  competencies: string[]
  timestamp: string
}

export interface TuitionBreakdown {
  familyName: string
  studentName: string
  baseTuition: string
  slidingScaleAdjustment: string
  slidingScaleTier: string
  voucherCredit: string
  voucherProgram: string
  familyBalanceDue: string
  statusBadge: string
  billingCycle: string
}

export interface LearningStory {
  momentTitle: string
  studioName: string
  photoAlt: string
  caption: string
  guideName: string
  reactions: {
    hearts: number
    highFives: number
    comments: number
  }
  directMessage: {
    parentName: string
    parentMessage: string
    guideName: string
    guideReply: string
  }
}

export interface CopilotConversation {
  operatorPrompt: string
  copilotResponse: string
  actionPillLabel: string
  actionPillHref: string
  studioScope: string
  suggestedAction: string
}

export interface ShowcaseFeature {
  id: ShowcaseFeatureId
  eyebrow: string
  title: string
  subtitle: string
  description: string
  badge: string
  tabLabel: string
  tabIcon: 'BookOpen' | 'Receipt' | 'Users' | 'Bot'
  metric: ShowcaseMetric
  bullets: string[]
  featureBullets: string[]
  highlights: string[]
  actionPill: ShowcaseActionPill

  // Pillar-specific rich previews
  portfolioMilestone?: PortfolioMilestone
  tuitionBreakdown?: TuitionBreakdown
  learningStory?: LearningStory
  copilotConversation?: CopilotConversation

  // Foundational reassurance note
  foundationalNote?: string
}

export const SHOWCASE_FEATURES: ShowcaseFeature[] = [
  {
    id: 'portfolios',
    eyebrow: 'STUDENT AGENCY & GROWTH',
    tabLabel: 'Living Portfolios',
    tabIcon: 'BookOpen',
    badge: 'Student Agency & Growth',
    title: 'Living Portfolios & Multi-Age Mastery',
    subtitle:
      'Replace standardized test anxiety with dynamic student portfolios, narrative milestone feedback, and multi-age inquiry studio tracking.',
    description:
      'Replace standardized test anxiety with dynamic student portfolios, narrative milestone feedback, and multi-age inquiry studio tracking.',
    metric: {
      label: 'Evidence of Mastery',
      value: '100% Artifact-Backed',
      subtext: 'Over 480 inquiry milestones verified across mixed-age studios',
    },
    portfolioMilestone: {
      studentName: 'Maya Lin',
      studioName: 'Grade 4–6 Mixed Studio',
      projectTitle: 'Solar Decathlon Architectural Model',
      guideNote:
        'Maya demonstrated exceptional spatial mastery, calculating load-to-surface ratios using reclaimed cedar and drafting the passive ventilation layout independently.',
      guideName: 'Elena Rostova · Lead Studio Guide',
      statusBadge: 'Mastery Verified',
      competencies: ['Thermodynamics', 'Spatial Geometry', 'Structural Modeling'],
      timestamp: 'Today · 11:20 AM',
    },
    highlights: [
      'Project Milestones & Artifacts',
      'Multi-Age Studio Tracking',
      'Narrative Guide Feedback',
      'State Mastery Portfolios',
    ],
    bullets: [
      'Project Milestones & Artifacts: Rich multi-media evidence showing student progression and applied synthesis',
      'Multi-Age Studio Tracking: Mastery rubrics designed for mixed-age cohorts without rigid grade-level silos',
      'Narrative Guide Feedback: Thoughtful qualitative observations that replace high-stakes test anxiety',
      'State Mastery Portfolios: Instant evidence compilations formatted for charter authorizers and state ESA audits',
    ],
    featureBullets: [
      'Project Milestones & Artifacts: Rich multi-media evidence showing student progression and applied synthesis',
      'Multi-Age Studio Tracking: Mastery rubrics designed for mixed-age cohorts without rigid grade-level silos',
      'Narrative Guide Feedback: Thoughtful qualitative observations that replace high-stakes test anxiety',
      'State Mastery Portfolios: Instant evidence compilations formatted for charter authorizers and state ESA audits',
    ],
    foundationalNote:
      'Baseline attendance & safety rosters are captured seamlessly without disrupting studio flow.',
    actionPill: {
      label: 'Explore Living Portfolios',
      href: '/pilot',
    },
  },
  {
    id: 'tuition',
    eyebrow: 'FINANCIAL SUSTAINABILITY',
    tabLabel: 'Smart Tuition & Vouchers',
    tabIcon: 'Receipt',
    badge: 'Financial Sustainability',
    title: 'Sliding-Scale Tuition & State Voucher Remittance',
    subtitle:
      'Handle complex family billing with built-in sliding scale tiers, Florida Step Up / PEP and Arizona ESA voucher credits, and automatic split-household invoicing.',
    description:
      'Handle complex family billing with built-in sliding scale tiers, Florida Step Up / PEP and Arizona ESA voucher credits, and automatic split-household invoicing.',
    metric: {
      label: 'Voucher Remittance',
      value: '98.4% on Schedule',
      subtext: 'Step Up, PEP & ESA funds reconciled automatically',
    },
    tuitionBreakdown: {
      familyName: 'The Vance Family',
      studentName: 'Julian Vance (Upper Studio)',
      baseTuition: '$1,000.00',
      slidingScaleAdjustment: '-$200.00',
      slidingScaleTier: 'Tier 2 Community Index',
      voucherCredit: '-$750.00',
      voucherProgram: 'Florida Step Up / PEP Scholarship',
      familyBalanceDue: '$50.00',
      statusBadge: 'Dispatched to Portal',
      billingCycle: 'November 2026 Cycle',
    },
    highlights: [
      'Automatic State Voucher Deductions',
      'Sliding-Scale Income Indexing',
      'Split-Household Payments',
      '1-Click Direct Remittance Run',
    ],
    bullets: [
      'Automatic State Voucher Deductions: Direct credit mapping for Florida Step Up / PEP, Arizona ESA, and Utah Fits All',
      'Sliding-Scale Income Indexing: Tiered tuition formulas that calculate equitable family balances instantly',
      'Split-Household Payments: Automated dual-parent invoicing with customizable percentage splits and separate ledgers',
      '1-Click Direct Remittance Run: Export reconciled receipts pre-formatted for state agency audits and 501(c)(3) tax filings',
    ],
    featureBullets: [
      'Automatic State Voucher Deductions: Direct credit mapping for Florida Step Up / PEP, Arizona ESA, and Utah Fits All',
      'Sliding-Scale Income Indexing: Tiered tuition formulas that calculate equitable family balances instantly',
      'Split-Household Payments: Automated dual-parent invoicing with customizable percentage splits and separate ledgers',
      '1-Click Direct Remittance Run: Export reconciled receipts pre-formatted for state agency audits and 501(c)(3) tax filings',
    ],
    foundationalNote:
      'Door check-in records sync automatically to verify student enrollment days for state voucher disbursements.',
    actionPill: {
      label: 'View Tuition & Billing',
      href: '/pricing',
    },
  },
  {
    id: 'families',
    eyebrow: 'CONNECTED COMMUNITY',
    tabLabel: 'One Calm Family Home',
    tabIcon: 'Users',
    badge: 'Connected Community',
    title: 'One Calm Portal Replacing 5 Fragmented Apps',
    subtitle:
      'Eliminate the chaotic juggle of Brightwheel, Seesaw, Google Classroom, and WhatsApp. Keep daily learning stories, announcements, and direct guide chat in one transparent home.',
    description:
      'Eliminate the chaotic juggle of Brightwheel, Seesaw, Google Classroom, and WhatsApp. Keep daily learning stories, announcements, and direct guide chat in one transparent home.',
    metric: {
      label: 'Parent Experience',
      value: 'Zero App Fatigue',
      subtext: '1 unified feed replacing 5 separate logins and notification streams',
    },
    learningStory: {
      momentTitle: 'Morning Robotics & Physics Lab',
      studioName: 'Upper Inquiry Studio · Ages 9–12',
      photoAlt: 'Learners building gear-ratio rovers on the studio testing floor',
      caption:
        'Learners experimented with gear ratios today, discovering how torque tradeoffs let their rovers climb a 30° ramp without stalling.',
      guideName: 'Marcus Vance · STEM Guide',
      reactions: {
        hearts: 18,
        highFives: 12,
        comments: 4,
      },
      directMessage: {
        parentName: 'Rebecca Vance (Parent)',
        parentMessage: "Julian couldn't stop explaining gear torque at dinner tonight!",
        guideName: 'Marcus Vance (STEM Guide)',
        guideReply:
          'He engineered the double-reduction gearbox himself — such a joy to watch his persistence!',
      },
    },
    highlights: [
      'Daily Learning Photo Stories',
      'Direct Two-Way Guide Chat',
      'Instant Emergency Broadcasts',
      'Zero Parent App Fatigue',
    ],
    bullets: [
      'Daily Learning Photo Stories: High-resolution classroom moments tagged by studio and student',
      'Direct Two-Way Guide Chat: Respectful, scheduled messaging hours with zero personal cell phone clutter',
      'Instant Emergency Broadcasts: 1-tap SMS & push notices for campus weather or carpool updates',
      'Zero Parent App Fatigue: Tuition, calendar, learning progress, and studio stories under one calm login',
    ],
    featureBullets: [
      'Daily Learning Photo Stories: High-resolution classroom moments tagged by studio and student',
      'Direct Two-Way Guide Chat: Respectful, scheduled messaging hours with zero personal cell phone clutter',
      'Instant Emergency Broadcasts: 1-tap SMS & push notices for campus weather or carpool updates',
      'Zero Parent App Fatigue: Tuition, calendar, learning progress, and studio stories under one calm login',
    ],
    foundationalNote:
      'Pickup authorizations and guardian contact cards are always door-accessible for trusted carpools.',
    actionPill: {
      label: 'See the Parent Portal',
      href: '/pilot',
    },
  },
  {
    id: 'copilot',
    eyebrow: 'OPERATIONAL INTELLIGENCE',
    tabLabel: 'AI School Copilot',
    tabIcon: 'Bot',
    badge: 'Operational Intelligence',
    title: 'Your AI Co-Director & Operator Colleague',
    subtitle:
      'Run an entire microschool with a lean 1–2 person team. Converse with an AI copilot that plans inquiry studios, calculates voucher tuition, drafts parent updates, and audits compliance.',
    description:
      'Run an entire microschool with a lean 1–2 person team. Converse with an AI copilot that plans inquiry studios, calculates voucher tuition, drafts parent updates, and audits compliance.',
    metric: {
      label: 'Operator Time Saved',
      value: '14 hrs / week',
      subtext: 'Automated studio planning, voucher reconciliation, and parent drafts',
    },
    copilotConversation: {
      operatorPrompt: 'Can you help plan a physics workshop next Tuesday?',
      copilotResponse:
        "I'd love to! Would you like that for the Elementary Studio during their morning inquiry block? I can tie it into Newton's Laws and pre-fill family materials.",
      actionPillLabel: 'Plan & Share Studio',
      actionPillHref: '/pilot',
      studioScope: 'Elementary Inquiry Studio · Morning Block',
      suggestedAction: 'Link to Newton’s Laws rubric and generate supply checklist',
    },
    highlights: [
      'Natural Conversational Planning',
      'Live School Context Awareness',
      '1-Click Administrative Execution',
      'Voice Dictation & Mobile Ready',
    ],
    bullets: [
      'Natural Conversational Planning: Plan multi-week inquiry studios aligned with state standards in seconds',
      'Live School Context Awareness: Grounded in your actual student roster, studio rhythm, and calendar',
      '1-Click Administrative Execution: From studio drafting to parent update dispatch with a single review',
      'Voice Dictation & Mobile Ready: Dictate quick guide observations between studios without opening a laptop',
    ],
    featureBullets: [
      'Natural Conversational Planning: Plan multi-week inquiry studios aligned with state standards in seconds',
      'Live School Context Awareness: Grounded in your actual student roster, studio rhythm, and calendar',
      '1-Click Administrative Execution: From studio drafting to parent update dispatch with a single review',
      'Voice Dictation & Mobile Ready: Dictate quick guide observations between studios without opening a laptop',
    ],
    foundationalNote:
      'Copilot cross-checks daily presence records against licensing staff-to-student ratio requirements.',
    actionPill: {
      label: 'Experience the AI Copilot',
      href: '/pilot',
    },
  },
]

/**
 * Lookup helper to retrieve a showcase feature by its unique id.
 */
export function getShowcaseFeature(id: string): ShowcaseFeature | undefined {
  return SHOWCASE_FEATURES.find((feature) => feature.id === id)
}
