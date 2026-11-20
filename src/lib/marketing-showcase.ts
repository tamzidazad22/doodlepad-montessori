export const SHOWCASE_SEGMENT_SECONDS = 7

export type ShowcaseFeatureId =
  | 'attendance'
  | 'billing'
  | 'schedule'
  | 'copilot'

export interface ShowcaseFeature {
  id: ShowcaseFeatureId
  number: string
  tabLabel: string
  shortLabel: string
  route: `/${ShowcaseFeatureId}`
  pageTitle: string
  pageDescription: string
  valueRibbon: string
  sidebarLabel: string
  accent: 'emerald' | 'blue' | 'violet'
}

/**
 * Shared tour metadata. Keep this export stable: the landing page, tests, and any
 * future embedded demos can all use the same ordering and route contract.
 */
export const SHOWCASE_FEATURES: ShowcaseFeature[] = [
  {
    id: 'attendance',
    number: '01',
    tabLabel: '01 Daily Log & Attendance',
    shortLabel: 'Attendance',
    route: '/attendance',
    pageTitle: 'Daily Log & Attendance',
    pageDescription: 'A calm, complete morning roll call.',
    valueRibbon:
      'Morning roll call in 15 seconds. Instant safety manifest and state attendance compliance.',
    sidebarLabel: 'Daily Log & Attendance',
    accent: 'emerald',
  },
  {
    id: 'billing',
    number: '02',
    tabLabel: '02 Invoicing & ESA Vouchers',
    shortLabel: 'Billing',
    route: '/billing',
    pageTitle: 'Invoicing & Tuition Plans',
    pageDescription: 'Tuition, discounts, and state funds reconciled.',
    valueRibbon:
      '1-click monthly billing. Automatic Step Up / ESA voucher deductions and parent receipts.',
    sidebarLabel: 'Invoicing & Billing',
    accent: 'blue',
  },
  {
    id: 'schedule',
    number: '03',
    tabLabel: '03 Studios & Scheduling',
    shortLabel: 'Schedule',
    route: '/schedule',
    pageTitle: 'Studio Calendar & Scheduling',
    pageDescription: 'A living rhythm for every studio and guide.',
    valueRibbon:
      'Schedule mixed-age studios, recurring subjects, and guide assignments in one rhythm.',
    sidebarLabel: 'Schedule',
    accent: 'violet',
  },
  {
    id: 'copilot',
    number: '04',
    tabLabel: '04 AI School Copilot',
    shortLabel: 'Copilot',
    route: '/copilot',
    pageTitle: 'Autonomous School Copilot',
    pageDescription: 'Turn school context into finished operator work.',
    valueRibbon:
      'Turn daily classroom observations into polished family newsletters in seconds.',
    sidebarLabel: 'Copilot',
    accent: 'emerald',
  },
]

export function getShowcaseFeature(id: string): ShowcaseFeature | undefined {
  return SHOWCASE_FEATURES.find((feature) => feature.id === id)
}

export function getAdjacentShowcaseFeature(
  id: ShowcaseFeatureId,
  direction: -1 | 1,
): ShowcaseFeatureId {
  const currentIndex = SHOWCASE_FEATURES.findIndex(
    (feature) => feature.id === id,
  )
  const nextIndex =
    (currentIndex + direction + SHOWCASE_FEATURES.length) %
    SHOWCASE_FEATURES.length

  return SHOWCASE_FEATURES[nextIndex].id
}

export function formatShowcaseTimecode(
  activeIndex: number,
  segmentElapsedSeconds: number,
): string {
  const totalSeconds = SHOWCASE_FEATURES.length * SHOWCASE_SEGMENT_SECONDS
  const elapsedSeconds = Math.min(
    totalSeconds,
    Math.max(
      0,
      activeIndex * SHOWCASE_SEGMENT_SECONDS + segmentElapsedSeconds,
    ),
  )

  return `0:${String(Math.floor(elapsedSeconds)).padStart(2, '0')} / 0:${String(totalSeconds).padStart(2, '0')}`
}
