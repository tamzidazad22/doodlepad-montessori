// Unread badges. Pure parts shared by the server and the sidebar.

export const SEEN_AREAS = ['messages', 'billing'] as const
export type SeenArea = (typeof SEEN_AREAS)[number]
export type Badges = Partial<Record<string, number>>

export const isSeenArea = (value: unknown): value is SeenArea =>
  typeof value === 'string' && (SEEN_AREAS as readonly string[]).includes(value)

/** The page that counts as "reading" an area, for each role that has unread badges. */
export const SEEN_PATHS: Record<string, Partial<Record<SeenArea, string>>> = {
  parent: { messages: '/parents/messages', billing: '/parents/billing' },
  teacher_guide: { messages: '/teacher-messages' },
  student: { messages: '/student-messages' },
}

/** The area a person has just opened, or null when this page clears nothing. */
export function areaForPath(role: string, path: string): SeenArea | null {
  const paths = SEEN_PATHS[role] ?? {}
  return (SEEN_AREAS.find((area) => paths[area] === path) as SeenArea | undefined) ?? null
}

/** "9+" past nine, so a badge never grows wide. */
export const badgeText = (count: number) => (count > 9 ? '9+' : String(count))
