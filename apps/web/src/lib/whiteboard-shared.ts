// Pure logic for the collaborative (shared) whiteboard. No React, no DOM, no network, no database:
// the API route and the client both call these helpers, and tests/whiteboard-shared-board.test.mjs
// covers them. The server is the only place that decides who an author is.

import { MAX_AUTHOR_ID_LENGTH, MAX_AUTHOR_NAME_LENGTH, MAX_OBJECTS, PARTICIPANT_COLORS, cleanObject, type BoardDoc, type BoardObject } from './whiteboard'

export const SHARED_MAX_ADD = 50 // objects per request
export const SHARED_MAX_REMOVE = 200 // ids per request
export const SHARED_MAX_BODY_BYTES = 2_000_000
export const SHARED_MAX_RETRIES = 4 // compare-and-swap attempts on the board version
export const SHARED_POLL_MS = 1000 // only while the shared tab is open and the page is visible
export const SHARED_FLUSH_MS = 250 // client batches new objects for this long before sending
export const SHARED_PENDING_GRACE_MS = 6000 // a sent-but-never-seen change stops being shown after this
export const SHARED_UNAVAILABLE_REASON = 'shared_board_not_migrated'
export const SHARED_UNAVAILABLE_MESSAGE = "Shared drawing isn't available yet."

/** Who is acting. `by` is a student id (students and parents acting as a child) or a user id (staff). */
export type SharedActor = { staff: boolean; by: string; byName: string }

export type SharedChange = {
  add?: unknown
  remove?: unknown
  clear?: unknown
  collaborative?: unknown
  locked?: unknown
}

export type SharedResult = { ok: true; doc: BoardDoc; changed: boolean } | { ok: false; status: number; error: string }

const fail = (status: number, error: string): SharedResult => ({ ok: false, status, error })

/** First word of a display name, length-capped. Falls back when the name is empty. */
export function firstNameOf(name: unknown, fallback: string): string {
  const first = typeof name === 'string' ? name.trim().split(/\s+/)[0] : ''
  return (first || fallback).slice(0, MAX_AUTHOR_NAME_LENGTH)
}

/** Overwrites any client-claimed author with the server's view of who is acting. */
export function stampAuthor<T extends BoardObject>(obj: T, actor: SharedActor): T {
  return { ...obj, by: actor.by.slice(0, MAX_AUTHOR_ID_LENGTH), byName: actor.byName.slice(0, MAX_AUTHOR_NAME_LENGTH) }
}

/** Staff may remove anything; everyone else only what they drew themselves. */
export function canRemoveObject(obj: Pick<BoardObject, 'by'>, actor: SharedActor): boolean {
  return actor.staff || (typeof obj.by === 'string' && obj.by === actor.by)
}

const validId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64

/**
 * Apply one change request to the shared board document: clear (staff), removes, then adds, merged by
 * object id. Never trusts client authors. Pure: returns a new doc and leaves the input untouched.
 */
export function applySharedChange(doc: BoardDoc, change: SharedChange, actor: SharedActor): SharedResult {
  const adds = change.add === undefined || change.add === null ? [] : change.add
  const removes = change.remove === undefined || change.remove === null ? [] : change.remove
  if (!Array.isArray(adds) || !Array.isArray(removes)) return fail(400, 'Send drawings as a list.')
  if (adds.length > SHARED_MAX_ADD) return fail(413, 'Too many drawings at once.')
  if (removes.length > SHARED_MAX_REMOVE) return fail(413, 'Too many drawings at once.')

  if (change.collaborative !== undefined && !actor.staff) return fail(403, 'Only your teacher can turn collaboration on or off.')
  if (change.locked !== undefined && !actor.staff) return fail(403, 'Only your teacher can lock or unlock drawing.')
  if (change.clear === true && !actor.staff) return fail(403, 'Only your teacher can clear the shared board.')

  let collaborative: boolean
  if (change.locked !== undefined) {
    collaborative = !change.locked
  } else if (change.collaborative !== undefined) {
    collaborative = change.collaborative === true
  } else {
    collaborative = doc.collaborative === true && doc.locked !== true
  }

  const touchesDrawings = change.clear === true || adds.length > 0 || removes.length > 0
  if (!actor.staff && touchesDrawings && (!collaborative || doc.collaborative !== true || doc.locked === true)) return fail(403, 'Collaboration is off.')

  let objects = doc.objects.slice()
  if (change.clear === true) objects = []

  if (removes.length) {
    const byId = new Map(objects.map((o) => [o.id, o]))
    const drop = new Set<string>()
    for (const id of removes) {
      if (!validId(id)) continue
      const existing = byId.get(id)
      if (!existing) continue // already gone: removing twice is fine
      if (!canRemoveObject(existing, actor)) return fail(403, 'You can only erase your own drawings.')
      drop.add(id)
    }
    if (drop.size) objects = objects.filter((o) => !drop.has(o.id))
  }

  if (adds.length) {
    const index = new Map(objects.map((o, i) => [o.id, i]))
    for (let i = 0; i < adds.length; i++) {
      const raw = adds[i]
      if (!raw || typeof raw !== 'object' || !validId((raw as { id?: unknown }).id)) continue
      const clean = cleanObject(raw, i)
      if (!clean) continue
      const stamped = stampAuthor(clean, actor)
      const at = index.get(stamped.id)
      if (at === undefined) {
        index.set(stamped.id, objects.length)
        objects.push(stamped)
      } else if (canRemoveObject(objects[at], actor)) {
        objects[at] = stamped
      } else {
        return fail(403, 'That drawing belongs to someone else.')
      }
    }
  }

  if (objects.length > MAX_OBJECTS) return fail(413, 'The shared board is full. Ask your teacher to clear it.')
  const changed = objects.length !== doc.objects.length || collaborative !== (doc.collaborative === true) || change.clear === true || adds.length > 0 || removes.length > 0
  const next: BoardDoc = { ...doc, objects }
  const isLocked = change.locked !== undefined ? change.locked === true : doc.locked === true
  if (collaborative && !isLocked) {
    next.collaborative = true
    delete next.locked
  } else {
    delete next.collaborative
    if (isLocked) {
      next.locked = true
    } else {
      delete next.locked
    }
  }
  return { ok: true, doc: next, changed }
}

// ---- Fallback detection ----------------------------------------------------------------------

type DbErrorLike = { code?: string; message?: string } | null | undefined

/** True when the whiteboard_boards migration has not been applied yet. */
export function isMissingBoardsTableError(error: DbErrorLike): boolean {
  if (!error) return false
  const message = error.message || ''
  return error.code === '42P01' || error.code === 'PGRST205' || (/whiteboard_boards/.test(message) && /(does not exist|schema cache|not find)/i.test(message))
}

/**
 * True when the database cannot store a shared board yet: the table is missing, or the kind CHECK from
 * the original migration still rejects 'shared' (Postgres 23514 until 20261217 is applied).
 */
export function isSharedBoardUnavailable(error: DbErrorLike): boolean {
  if (!error) return false
  return isMissingBoardsTableError(error) || error.code === '23514' || /whiteboard_boards_kind_check/.test(error.message || '')
}

export const sharedUnavailableBody = () => ({
  unavailable: true as const,
  reason: SHARED_UNAVAILABLE_REASON,
  error: SHARED_UNAVAILABLE_MESSAGE,
})

// ---- Author colors and labels ----------------------------------------------------------------

/** Stable color for an author id (same person, same color, on every screen). */
export function sharedAuthorColor(by: string | undefined | null): string {
  const s = by || ''
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return PARTICIPANT_COLORS[Math.abs(h) % PARTICIPANT_COLORS.length]
}

export type SharedParticipant = { by: string; name: string; color: string; count: number }

/** Distinct authors on the board, most drawings first, for the legend. */
export function sharedParticipants(objects: readonly BoardObject[]): SharedParticipant[] {
  const map = new Map<string, SharedParticipant>()
  for (const o of objects) {
    if (!o.by) continue
    const p = map.get(o.by)
    if (p) p.count++
    else map.set(o.by, { by: o.by, name: o.byName || 'Someone', color: sharedAuthorColor(o.by), count: 1 })
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

// ---- Client: local optimistic changes vs. the server copy -------------------------------------

export type PendingAdd = { obj: BoardObject; sentAt: number | null }
export type PendingRemove = { id: string; sentAt: number | null }
export type PendingChanges = { adds: PendingAdd[]; removes: PendingRemove[] }

export const emptyPending = (): PendingChanges => ({ adds: [], removes: [] })

/**
 * What to show now: the server's objects, minus our not-yet-confirmed erases, plus our not-yet-confirmed
 * adds. A pending change is retired once the server agrees (the object appears, or is gone), or after a
 * grace period once it was sent but never showed up (e.g. the teacher cleared the board meanwhile).
 * Unsent changes are never expired, so nothing the person just drew can flicker away.
 */
export function reconcileShared(
  server: readonly BoardObject[],
  pending: PendingChanges,
  now: number,
  graceMs: number = SHARED_PENDING_GRACE_MS,
): { objects: BoardObject[]; pending: PendingChanges } {
  const serverIds = new Set(server.map((o) => o.id))
  const adds = pending.adds.filter((a) => !serverIds.has(a.obj.id) && !(a.sentAt !== null && now - a.sentAt > graceMs))
  const removes = pending.removes.filter((r) => serverIds.has(r.id) && !(r.sentAt !== null && now - r.sentAt > graceMs))
  const hidden = new Set(removes.map((r) => r.id))
  const objects = server.filter((o) => !hidden.has(o.id)).concat(adds.filter((a) => !hidden.has(a.obj.id)).map((a) => a.obj))
  return { objects, pending: { adds, removes } }
}

/**
 * Turn the canvas's "here is the whole next list" callback into a minimal change against what is shown:
 * new ids become adds, vanished ids become removes, and removes the person may not make are dropped
 * (the canvas simply repaints the object).
 */
export function diffCanvasChange(
  current: readonly BoardObject[],
  next: readonly BoardObject[],
  actor: SharedActor,
): { add: BoardObject[]; remove: string[] } {
  const before = new Set(current.map((o) => o.id))
  const after = new Set(next.map((o) => o.id))
  const add = next.filter((o) => !before.has(o.id)).map((o) => stampAuthor(o, actor))
  const remove = current.filter((o) => !after.has(o.id) && canRemoveObject(o, actor)).map((o) => o.id)
  return { add, remove }
}

/** Undo in shared mode: the id of this person's most recent drawing still on the board, if any. */
export function lastOwnObjectId(present: readonly BoardObject[], actor: SharedActor): string | null {
  for (let i = present.length - 1; i >= 0; i--) if (present[i].by === actor.by) return present[i].id
  return null
}

// ---- Client: clear suppression and keepalive chunking ------------------------------------------

/**
 * After staff press Clear, the old board can still come back from a poll that lands before the clear
 * reaches the server. Ignore server snapshots until the clear is acknowledged (its POST returned the
 * version it produced) and a snapshot at that version or later arrives, or the grace window passes.
 * A snapshot AT the clear's version is exactly the cleared state, so it is safe to accept.
 */
export function shouldIgnoreServerSnapshot(args: {
  clearPending: boolean
  clearVersion: number | null
  snapshotVersion: number
  clearedAt: number
  now: number
  graceMs?: number
}): boolean {
  if (!args.clearPending) return false
  if (args.now - args.clearedAt > (args.graceMs ?? SHARED_PENDING_GRACE_MS)) return false
  if (args.clearVersion === null) return true // the server has not acknowledged the clear yet
  return args.snapshotVersion < args.clearVersion
}

export type SharedQueue = { add: BoardObject[]; remove: string[]; clear: boolean }

export const SHARED_KEEPALIVE_MAX_BYTES = 48_000 // browsers cap keepalive bodies at about 64KB in total

const byteLength = (s: string): number => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : s.length)

/**
 * Split a leftover queue into requests whose JSON stays under maxBytes (including `overheadBytes` for the
 * envelope the caller adds). Order is kept: clear first, then removes, then adds. A single object bigger
 * than the limit still goes out alone (the server's own limits decide), never silently dropped.
 */
export function chunkSharedQueue(queue: SharedQueue, maxBytes: number = SHARED_KEEPALIVE_MAX_BYTES, overheadBytes = 0): SharedQueue[] {
  const chunks: SharedQueue[] = []
  const base = overheadBytes + 40 // keys, braces, clear flag
  let cur: SharedQueue = { add: [], remove: [], clear: queue.clear }
  let size = base
  const flushCur = () => {
    if (cur.clear || cur.add.length || cur.remove.length) chunks.push(cur)
    cur = { add: [], remove: [], clear: false }
    size = base
  }
  for (const id of queue.remove) {
    const n = byteLength(JSON.stringify(id)) + 1
    if (cur.remove.length >= SHARED_MAX_REMOVE || (size + n > maxBytes && (cur.remove.length || cur.add.length))) flushCur()
    cur.remove.push(id)
    size += n
  }
  for (const obj of queue.add) {
    const n = byteLength(JSON.stringify(obj)) + 1
    if (cur.add.length >= SHARED_MAX_ADD || (size + n > maxBytes && (cur.remove.length || cur.add.length))) flushCur()
    cur.add.push(obj)
    size += n
  }
  flushCur()
  return chunks
}

// ---- Live cursor presence -------------------------------------------------------------------

export type ClientCursor = {
  by: string
  byName: string
  x: number // canvas coordinates 0..1200
  y: number // canvas coordinates 0..800
  color: string
  updatedAt: number
}

export function isCursorFresh(cursor: ClientCursor, now: number, maxAgeMs = 4000): boolean {
  return now - cursor.updatedAt <= maxAgeMs
}
