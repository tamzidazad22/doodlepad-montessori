/**
 * Pure, dependency-free helpers for the printable wall timetable.
 *
 * The wall schedule turns a day's sessions into a small set of named daily blocks
 * (Arrival → Dismissal) for posting on a classroom wall or a staff noticeboard. Every
 * function here works on plain objects so it can be unit-tested without a database,
 * a time zone, or the React layer.
 */

/** One scheduled session, already resolved to a local day and minutes-since-midnight. */
export type WallSession = {
  id: string
  /** Classroom / group name, e.g. "Explorers". */
  classroom: string
  /** Activity or lesson title. */
  title: string
  /** Staff / guide names assigned to this session. */
  staff: string[]
  /** Local calendar day, "YYYY-MM-DD". */
  date: string
  /** Minutes since local midnight the session starts. */
  startMin: number
  /** Minutes since local midnight the session ends. */
  endMin: number
}

/** A named slot in the daily rhythm, with the half-open minute window [startMin, endMin) it owns. */
export type WallBlockDefinition = {
  name: string
  startMin: number
  endMin: number
}

export type WallScheduleView = 'classroom' | 'staff'

export type WallScheduleOptions = {
  /** Group columns by classroom (default) or by staff member. */
  view?: WallScheduleView
  /** Restrict to a single local day. When omitted, every session is kept. */
  date?: string
  /** Override the daily block template. Must be contiguous and cover the day. */
  blocks?: WallBlockDefinition[]
}

/** One named block within a column, resolved for printing. */
export type WallScheduleBlock = {
  name: string
  /** Earliest session start in the block, or the template start when empty. */
  startMin: number
  /** Latest session end in the block, or the template end when empty. */
  endMin: number
  /** Human time range, e.g. "8:30 – 11:00 am". */
  timeRange: string
  /** Distinct staff assigned across this block's sessions, in first-seen order. */
  staff: string[]
  /** Short "Ms. Lopez & Mr. Chen" / "Unassigned" summary for the block. */
  staffLabel: string
  sessions: WallSession[]
  /** True when no session falls in this block (shown as a quiet placeholder). */
  empty: boolean
}

/** One wall-schedule column: a classroom (classroom view) or a staff member (staff view). */
export type WallScheduleColumn = {
  key: string
  label: string
  blocks: WallScheduleBlock[]
}

export type WallSchedule = {
  view: WallScheduleView
  date?: string
  /** Block names in order, for a shared left-hand rail / header. */
  blockNames: string[]
  columns: WallScheduleColumn[]
}

/**
 * The default Montessori-style daily rhythm. Windows are half-open and contiguous so every
 * minute of the day lands in exactly one block.
 */
export const DEFAULT_WALL_BLOCKS: WallBlockDefinition[] = [
  { name: 'Arrival', startMin: 8 * 60, endMin: 8 * 60 + 30 },
  { name: 'Morning Work Cycle', startMin: 8 * 60 + 30, endMin: 11 * 60 },
  { name: 'Snack / Outdoor', startMin: 11 * 60, endMin: 12 * 60 },
  { name: 'Afternoon Work Cycle', startMin: 12 * 60, endMin: 14 * 60 + 30 },
  { name: 'Dismissal', startMin: 14 * 60 + 30, endMin: 15 * 60 + 30 },
]

const UNASSIGNED = 'Unassigned'

/** "8:05 am", "12:00 pm", "9:00 am". Minutes are clamped into a single day. */
export function formatClock(minutes: number): string {
  const m = Math.max(0, Math.min(24 * 60, Math.round(minutes)))
  const total = m % (24 * 60)
  const hour24 = Math.floor(total / 60)
  const min = total % 60
  const meridiem = hour24 < 12 ? 'am' : 'pm'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${hour12}:${String(min).padStart(2, '0')} ${meridiem}`
}

/**
 * "8:30 – 11:00 am" (shared meridiem) or "11:00 am – 12:30 pm" (both shown when they differ).
 */
export function formatBlockTimeRange(startMin: number, endMin: number): string {
  const start = formatClock(startMin)
  const end = formatClock(endMin)
  const startMeridiem = start.slice(-2)
  const endMeridiem = end.slice(-2)
  if (startMeridiem === endMeridiem) {
    return `${start.slice(0, -3)} – ${end}`
  }
  return `${start} – ${end}`
}

/** "Ms. Lopez & Mr. Chen", "Ms. Lopez", or "Unassigned" when there are no names. */
export function formatStaffNames(staff: string[]): string {
  const names = staff.filter((name) => name && name.trim().length > 0)
  if (names.length === 0) return UNASSIGNED
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} & ${names[1]}`
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

/** The index of the block whose window contains `startMin`; clamps to the last block. */
export function blockIndexFor(startMin: number, blocks: WallBlockDefinition[]): number {
  for (let i = 0; i < blocks.length; i++) {
    if (startMin < blocks[i].endMin) return i
  }
  return blocks.length - 1
}

function uniqueInOrder(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    if (v && v.trim().length > 0 && !seen.has(v)) {
      seen.add(v)
      out.push(v)
    }
  }
  return out
}

function resolveBlock(
  definition: WallBlockDefinition,
  sessions: WallSession[],
): WallScheduleBlock {
  const sorted = [...sessions].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const empty = sorted.length === 0
  const startMin = empty ? definition.startMin : Math.min(...sorted.map((s) => s.startMin))
  const endMin = empty ? definition.endMin : Math.max(...sorted.map((s) => s.endMin))
  const staff = uniqueInOrder(sorted.flatMap((s) => s.staff))
  return {
    name: definition.name,
    startMin,
    endMin,
    timeRange: formatBlockTimeRange(startMin, endMin),
    staff,
    staffLabel: formatStaffNames(staff),
    sessions: sorted,
    empty,
  }
}

/**
 * Groups sessions into the named daily blocks, one column per classroom (classroom view)
 * or per staff member (staff view). Every column always carries the full block template so
 * the printed timetable reads Arrival → Dismissal even where a block is empty.
 */
export function buildWallSchedule(
  sessions: WallSession[],
  options: WallScheduleOptions = {},
): WallSchedule {
  const view: WallScheduleView = options.view ?? 'classroom'
  const blocks = options.blocks && options.blocks.length ? options.blocks : DEFAULT_WALL_BLOCKS
  const scoped = options.date ? sessions.filter((s) => s.date === options.date) : sessions

  // Bucket sessions by column key, then by block index.
  const buckets = new Map<string, { label: string; blocks: WallSession[][] }>()
  const ensure = (key: string, label: string) => {
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { label, blocks: blocks.map(() => []) }
      buckets.set(key, bucket)
    }
    return bucket
  }

  for (const session of scoped) {
    const blockIdx = blockIndexFor(session.startMin, blocks)
    if (view === 'staff') {
      const names = uniqueInOrder(session.staff)
      const columnKeys = names.length ? names : [UNASSIGNED]
      for (const name of columnKeys) {
        ensure(name, name).blocks[blockIdx].push(session)
      }
    } else {
      const key = session.classroom || 'Classroom'
      ensure(key, key).blocks[blockIdx].push(session)
    }
  }

  const columns: WallScheduleColumn[] = [...buckets.entries()]
    .sort(([a], [b]) => {
      // Keep the "Unassigned" staff column last.
      if (a === UNASSIGNED) return 1
      if (b === UNASSIGNED) return -1
      return a.localeCompare(b)
    })
    .map(([key, bucket]) => ({
      key,
      label: bucket.label,
      blocks: bucket.blocks.map((sessionsInBlock, i) => resolveBlock(blocks[i], sessionsInBlock)),
    }))

  return {
    view,
    date: options.date,
    blockNames: blocks.map((b) => b.name),
    columns,
  }
}

/** Convenience: an empty wall schedule carrying just the block template (for "no sessions" states). */
export function emptyWallSchedule(options: WallScheduleOptions = {}): WallSchedule {
  const blocks = options.blocks && options.blocks.length ? options.blocks : DEFAULT_WALL_BLOCKS
  return {
    view: options.view ?? 'classroom',
    date: options.date,
    blockNames: blocks.map((b) => b.name),
    columns: [],
  }
}
