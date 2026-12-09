export type ToolId = string

export interface Tool {
  id: ToolId
  label: string
  monthlyUSD: number
  weeklyHours: number
}

export interface Category {
  id: string
  label: string
  tools: Tool[]
}

export type SelectedTools = Record<string, ToolId | null>

export interface ConsolidationPreset {
  label: string
  buttonLabel: string
  studentCount: number
  tools: SelectedTools
}

export interface ConsolidationResult {
  totalMonthlySpend: number
  totalAnnualSpend: number
  totalWeeklyHours: number
  totalMonthlyHours: number
  doodlepadMonthly: number
  doodlepadAnnual: number
  netAnnualSavings: number
  weeklyHoursSaved: number
  consolidationScore: number
  scoreBadge: string
  activeToolCount: number
  studentCount: number
}

export const CATEGORIES: Category[] = [
  {
    id: 'billing',
    label: 'Tuition, invoicing & billing',
    tools: [
      { id: 'quickbooks', label: 'QuickBooks Online', monthlyUSD: 60, weeklyHours: 5 },
      { id: 'stripe_billing', label: 'Stripe Invoicing / Billing', monthlyUSD: 45, weeklyHours: 4 },
      { id: 'brightwheel', label: 'Brightwheel Billing Tier', monthlyUSD: 120, weeklyHours: 3.5 },
      { id: 'procare', label: 'Procare', monthlyUSD: 110, weeklyHours: 3.5 },
      { id: 'spreadsheets_manual', label: 'Manual Invoicing & Spreadsheets', monthlyUSD: 0, weeklyHours: 7.5 },
      { id: 'other_paid', label: 'Other Paid Billing Tool', monthlyUSD: 50, weeklyHours: 4.5 },
      { id: 'none', label: 'None', monthlyUSD: 0, weeklyHours: 0 },
    ],
  },
  {
    id: 'messaging',
    label: 'Family messaging & announcements',
    tools: [
      { id: 'remind', label: 'Remind Hub', monthlyUSD: 35, weeklyHours: 3 },
      { id: 'classdojo', label: 'ClassDojo Beyond / School', monthlyUSD: 25, weeklyHours: 3.5 },
      { id: 'parentsquare', label: 'ParentSquare', monthlyUSD: 40, weeklyHours: 3 },
      { id: 'whatsapp_groups', label: 'WhatsApp / Text Threads', monthlyUSD: 0, weeklyHours: 5.5 },
      { id: 'mailchimp', label: 'Mailchimp / Email Blasts', monthlyUSD: 30, weeklyHours: 3.5 },
      { id: 'email_only', label: 'Fragmented Email Chains', monthlyUSD: 0, weeklyHours: 6 },
    ],
  },
  {
    id: 'admissions',
    label: 'Admissions, enrollment & paperwork',
    tools: [
      { id: 'docusign', label: 'DocuSign', monthlyUSD: 45, weeklyHours: 3 },
      { id: 'jotform', label: 'JotForm Pro / Forms', monthlyUSD: 39, weeklyHours: 3 },
      { id: 'google_forms', label: 'Google Forms / Drive', monthlyUSD: 0, weeklyHours: 5 },
      { id: 'typeform', label: 'Typeform', monthlyUSD: 35, weeklyHours: 2.5 },
      { id: 'paper_packets', label: 'Paper Admission Packets', monthlyUSD: 15, weeklyHours: 6.5 },
      { id: 'other_forms', label: 'Other Forms Tool', monthlyUSD: 30, weeklyHours: 3 },
    ],
  },
  {
    id: 'attendance',
    label: 'Daily attendance, check-in & timeclock',
    tools: [
      { id: 'brightwheel_att', label: 'Brightwheel Check-in', monthlyUSD: 90, weeklyHours: 2.5 },
      { id: 'procare_att', label: 'Procare Attendance', monthlyUSD: 85, weeklyHours: 2.5 },
      { id: 'paper_clipboards', label: 'Paper Sign-In Clipboards', monthlyUSD: 10, weeklyHours: 5 },
      { id: 'google_sheets_att', label: 'Google Sheets / Excel', monthlyUSD: 0, weeklyHours: 4 },
      { id: 'none_informal', label: 'Informal / None', monthlyUSD: 0, weeklyHours: 2 },
    ],
  },
  {
    id: 'scheduling',
    label: 'Class scheduling & school calendar',
    tools: [
      { id: 'calendly', label: 'Calendly Standard', monthlyUSD: 20, weeklyHours: 2 },
      { id: 'google_calendar', label: 'Google Calendar / Notion', monthlyUSD: 0, weeklyHours: 3.5 },
      { id: 'when_i_work', label: 'When I Work / Deputy', monthlyUSD: 35, weeklyHours: 2 },
      { id: 'acuity', label: 'Acuity Scheduling', monthlyUSD: 25, weeklyHours: 2 },
      { id: 'spreadsheets_sched', label: 'Spreadsheets', monthlyUSD: 0, weeklyHours: 4.5 },
    ],
  },
  {
    id: 'portfolios',
    label: 'Learning logs, portfolios & progress reports',
    tools: [
      { id: 'seesaw', label: 'Seesaw for Schools', monthlyUSD: 45, weeklyHours: 4 },
      { id: 'transparent_classroom', label: 'Transparent Classroom', monthlyUSD: 60, weeklyHours: 3.5 },
      { id: 'toddle', label: 'Toddle', monthlyUSD: 55, weeklyHours: 3.5 },
      { id: 'google_drive_portfolios', label: 'Google Drive / Slides Folders', monthlyUSD: 0, weeklyHours: 6 },
      { id: 'pen_paper_binders', label: 'Physical Binders & Report Cards', monthlyUSD: 20, weeklyHours: 7 },
    ],
  },
]

export const PRESETS: Record<'starter' | 'typical' | 'sprawl' | 'custom', ConsolidationPreset> = {
  starter: {
    label: 'Starter Microschool',
    buttonLabel: 'Starter Stack',
    studentCount: 12,
    tools: {
      billing: 'spreadsheets_manual',
      messaging: 'whatsapp_groups',
      admissions: 'google_forms',
      attendance: 'paper_clipboards',
      scheduling: 'google_calendar',
      portfolios: 'pen_paper_binders',
    },
  },
  typical: {
    label: 'Typical Operating Microschool',
    buttonLabel: 'Typical Microschool',
    studentCount: 20,
    tools: {
      billing: 'quickbooks',
      messaging: 'remind',
      admissions: 'jotform',
      attendance: 'google_sheets_att',
      scheduling: 'google_calendar',
      portfolios: 'google_drive_portfolios',
    },
  },
  sprawl: {
    label: 'Heavy Software Sprawl',
    buttonLabel: 'Multi-App Sprawl',
    studentCount: 32,
    tools: {
      billing: 'brightwheel',
      messaging: 'parentsquare',
      admissions: 'docusign',
      attendance: 'brightwheel_att',
      scheduling: 'calendly',
      portfolios: 'seesaw',
    },
  },
  custom: {
    label: 'Custom Stack',
    buttonLabel: 'Custom Stack',
    studentCount: 20,
    tools: {},
  },
}

export const STUDENT_COUNTS = [12, 20, 32, 50]

const roundToOneDecimal = (value: number) => Math.round(value * 10) / 10

export function getDoodlepadPricing(studentCount: number): { monthly: number; annual: number } {
  const monthly = studentCount <= 25 ? 99 : 189
  return { monthly, annual: monthly * 12 }
}

export function calculateConsolidationSavings(
  selectedTools: SelectedTools,
  studentCount: number
): ConsolidationResult {
  let totalMonthlySpend = 0
  let totalWeeklyHours = 0
  let activeToolCount = 0

  for (const category of CATEGORIES) {
    const selectedId = selectedTools[category.id]
    if (!selectedId) continue
    const tool = category.tools.find((t) => t.id === selectedId)
    if (!tool || tool.id === 'none') continue
    totalMonthlySpend += tool.monthlyUSD
    totalWeeklyHours += tool.weeklyHours
    activeToolCount++
  }

  const totalMonthlyHours = roundToOneDecimal(totalWeeklyHours * 4.2)
  const totalAnnualSpend = totalMonthlySpend * 12

  const { monthly: doodlepadMonthly, annual: doodlepadAnnual } = getDoodlepadPricing(studentCount)

  const netAnnualSavings = Math.max(0, totalAnnualSpend - doodlepadAnnual)

  const weeklyHoursSaved = roundToOneDecimal(totalWeeklyHours * 0.70)

  // Score: fragmented tool count (40%), weekly hours wasted (40%), cost leakage (20%)
  const toolScore = Math.min(40, (activeToolCount / 6) * 40)
  const hourScore = Math.min(40, (totalWeeklyHours / 30) * 40)
  const costScore = Math.min(20, (totalAnnualSpend / 2400) * 20)
  const consolidationScore = Math.round(toolScore + hourScore + costScore)

  let scoreBadge: string
  if (consolidationScore >= 80) {
    scoreBadge = 'Extreme Fragmentation — Huge Savings & Time Recovery'
  } else if (consolidationScore >= 60) {
    scoreBadge = 'Significant Friction — High Consolidation Opportunity'
  } else if (consolidationScore >= 40) {
    scoreBadge = 'Moderate Sprawl — Meaningful Hours Saved'
  } else {
    scoreBadge = 'Starting Out — Consolidate Early Before Sprawl Sets In'
  }

  return {
    totalMonthlySpend,
    totalAnnualSpend,
    totalWeeklyHours,
    totalMonthlyHours,
    doodlepadMonthly,
    doodlepadAnnual,
    netAnnualSavings,
    weeklyHoursSaved,
    consolidationScore,
    scoreBadge,
    activeToolCount,
    studentCount,
  }
}
