// Unread badges. Pure parts shared by the server and the sidebar.

export const SEEN_AREAS = ['messages', 'billing'] as const
export type SeenArea = (typeof SEEN_AREAS)[number]
export type Badges = Partial<Record<string, number>>

export const isSeenArea = (value: unknown): value is SeenArea =>
  typeof value === 'string' && (SEEN_AREAS as readonly string[]).includes(value)

/** The portal page that counts as "reading" an area, for a parent. */
export const PARENT_AREA_PATHS: Record<SeenArea, string> = {
  messages: '/parents/messages',
  billing: '/parents/billing',
}

/** "9+" past nine, so a badge never grows wide. */
export const badgeText = (count: number) => (count > 9 ? '9+' : String(count))
