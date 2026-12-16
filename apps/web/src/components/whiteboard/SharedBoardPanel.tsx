'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Lock, Unlock, Users } from 'lucide-react'
import BoardCanvas, { processImageFile, type ToolId } from '@/components/whiteboard/WhiteboardCanvas'
import WhiteboardToolbar from '@/components/whiteboard/WhiteboardToolbar'
import { BOARD_COLORS, MAX_OBJECTS, deserializeBoard, type BoardObject } from '@/lib/whiteboard'
import {
  SHARED_FLUSH_MS,
  SHARED_MAX_ADD,
  SHARED_MAX_REMOVE,
  SHARED_POLL_MS,
  chunkSharedQueue,
  diffCanvasChange,
  emptyPending,
  lastOwnObjectId,
  reconcileShared,
  sharedAuthorColor,
  sharedParticipants,
  shouldIgnoreServerSnapshot,
  type ClientCursor,
  type PendingChanges,
  type SharedActor,
} from '@/lib/whiteboard-shared'

type Props = {
  classId: string
  sessionId: string | null
  /** Who is drawing. The server stamps the real author; this is only used to label and permit locally. */
  actor: SharedActor
  /** Parent view: the child being drawn as, sent so the server can verify it. */
  studentId?: string | null
  /** The server answered that shared drawing is not available (migration not applied). */
  onUnavailable: () => void
  /** Teacher only: callback to switch to a different board view. */
  onSwitchView?: (view: 'grid' | 'board') => void
}

type Queue = { add: BoardObject[]; remove: string[]; clear: boolean }
const MAX_RETRIES = 3

/**
 * The collaborative board. Keeps a local optimistic list, sends only small change batches, polls the server
 * about once a second while this tab is open, and merges the two so nothing flickers or disappears.
 */
export default function SharedBoardPanel({ classId, sessionId, actor, studentId, onUnavailable, onSwitchView }: Props) {
  const [tool, setTool] = useState<ToolId>('pen')
  const [color, setColor] = useState<string>(BOARD_COLORS[0].value)
  const [width, setWidth] = useState(4)
  const [zoom, setZoom] = useState(1)
  const [shown, setShown] = useState<BoardObject[]>([])
  const [collab, setCollab] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)

  const [cursors, setCursors] = useState<ClientCursor[]>([])
  const lastCursor = useRef<{ x: number; y: number } | null>(null)
  const server = useRef<BoardObject[]>([])
  const pending = useRef<PendingChanges>(emptyPending())
  const shownRef = useRef<BoardObject[]>([])
  const queue = useRef<Queue>({ add: [], remove: [], clear: false })
  const inflight = useRef(false)
  const failures = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const version = useRef<number | null>(null)
  const alive = useRef(true)
  // A staff Clear in progress: server snapshots are ignored until it is acknowledged (see shouldIgnoreServerSnapshot).
  const clearState = useRef<{ pending: boolean; version: number | null; at: number }>({ pending: false, version: null, at: 0 })
  const clearEpoch = useRef(0)
  // Staff learn their real id from the server (it is what the server stamps); students already know theirs.
  const [me, setMe] = useState<SharedActor>(actor)
  const actorRef = useRef(me)
  useEffect(() => {
    actorRef.current = me
  })

  const scopeQs = `class=${classId}${sessionId ? `&session=${sessionId}` : ''}`

  const recompute = useCallback(() => {
    const r = reconcileShared(server.current, pending.current, Date.now())
    pending.current = r.pending
    shownRef.current = r.objects
    setShown(r.objects)
  }, [])

  const post = useCallback(
    (body: Record<string, unknown>, keepalive = false) =>
      fetch('/api/whiteboard/shared', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classId, sessionId, studentId: studentId ?? null, ...body }),
        keepalive,
      }),
    [classId, sessionId, studentId],
  )

  const flush = useCallback(async () => {
    if (inflight.current) return
    const q = queue.current
    if (!q.clear && !q.add.length && !q.remove.length) return
    const batch: Queue = { clear: q.clear, add: q.add.slice(0, SHARED_MAX_ADD), remove: q.remove.slice(0, SHARED_MAX_REMOVE) }
    queue.current = { clear: false, add: q.add.slice(batch.add.length), remove: q.remove.slice(batch.remove.length) }
    inflight.current = true
    const epoch = clearEpoch.current
    const liftClear = () => {
      if (batch.clear && epoch === clearEpoch.current) clearState.current = { pending: false, version: null, at: 0 }
    }
    const requeue = () => {
      if (epoch !== clearEpoch.current) return // a newer Clear happened meanwhile: never resurrect older drawings
      queue.current = { clear: queue.current.clear || batch.clear, add: [...batch.add, ...queue.current.add], remove: [...batch.remove, ...queue.current.remove] }
    }
    const rollback = () => {
      const addIds = new Set(batch.add.map((o) => o.id))
      const removeIds = new Set(batch.remove)
      pending.current = { adds: pending.current.adds.filter((a) => !addIds.has(a.obj.id)), removes: pending.current.removes.filter((r) => !removeIds.has(r.id)) }
    }
    try {
      const res = await post({ add: batch.add, remove: batch.remove, clear: batch.clear || undefined })
      if (!alive.current) return
      if (res.ok) {
        failures.current = 0
        if (batch.clear && epoch === clearEpoch.current) {
          const ack = (await res.json().catch(() => ({}))) as { version?: number }
          if (typeof ack.version === 'number') clearState.current.version = ack.version
          else clearState.current = { pending: false, version: null, at: 0 }
        }
        const at = Date.now()
        const addIds = new Set(batch.add.map((o) => o.id))
        const removeIds = new Set(batch.remove)
        pending.current = {
          adds: pending.current.adds.map((a) => (addIds.has(a.obj.id) ? { ...a, sentAt: at } : a)),
          removes: pending.current.removes.map((r) => (removeIds.has(r.id) ? { ...r, sentAt: at } : r)),
        }
        setNotice(null)
      } else {
        const data = (await res.json().catch(() => ({}))) as { unavailable?: boolean; error?: string }
        if (res.status === 503 || data.unavailable) {
          pending.current = emptyPending()
          queue.current = { add: [], remove: [], clear: false }
          clearState.current = { pending: false, version: null, at: 0 }
          onUnavailable()
        } else if (res.status >= 500 || res.status === 409) {
          failures.current += 1
          if (failures.current > MAX_RETRIES) {
            failures.current = 0
            liftClear()
            rollback()
            setNotice('Some drawings could not be shared. Try again.')
          } else requeue()
        } else {
          liftClear()
          rollback()
          if (res.status === 403 && /off/i.test(data.error || '')) setCollab(false)
          setNotice(data.error || 'That could not be shared.')
        }
      }
    } catch {
      failures.current += 1
      if (failures.current > MAX_RETRIES) {
        failures.current = 0
        liftClear()
        rollback()
        setNotice('You seem to be offline. Some drawings were not shared.')
      } else requeue()
    } finally {
      inflight.current = false
      if (alive.current) {
        recompute()
        const left = queue.current
        if (left.clear || left.add.length || left.remove.length) {
          clearTimeout(timer.current)
          timer.current = setTimeout(() => void flush(), failures.current ? 800 : SHARED_FLUSH_MS)
        }
      }
    }
  }, [post, onUnavailable, recompute])

  const schedule = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), SHARED_FLUSH_MS)
  }, [flush])

  // Leaving the tab (or hiding the page) sends whatever is still waiting, in keepalive-sized pieces.
  useEffect(() => {
    alive.current = true
    const q = queue
    const t = timer
    const send = post
    const pend = pending
    const drain = () => {
      clearTimeout(t.current)
      const left = q.current
      if (!left.clear && !left.add.length && !left.remove.length) return
      q.current = { add: [], remove: [], clear: false }
      const at = Date.now()
      const sent = new Set(left.add.map((o) => o.id))
      const gone = new Set(left.remove)
      pend.current = {
        adds: pend.current.adds.map((a) => (sent.has(a.obj.id) ? { ...a, sentAt: at } : a)),
        removes: pend.current.removes.map((r) => (gone.has(r.id) ? { ...r, sentAt: at } : r)),
      }
      // post() adds a small envelope (class, session, student); reserve room for it.
      const chunks = chunkSharedQueue(left, undefined, 400)
      const go = (c: Queue) => send({ add: c.add, remove: c.remove, clear: c.clear || undefined }, true).catch(() => undefined)
      // The chunk holding the clear goes first; the rest follow once it has been sent.
      const [first, ...rest] = chunks
      void go(first).then(() => rest.forEach((c) => void go(c)))
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') drain()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', drain)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', drain)
      alive.current = false
      drain()
    }
  }, [post])

  // Poll about once a second while this tab is mounted and the page is visible.
  useEffect(() => {
    let stopped = false
    let busy = false
    let t: ReturnType<typeof setTimeout> | undefined
    const next = () => {
      if (!stopped) t = setTimeout(tick, SHARED_POLL_MS)
    }
    async function tick() {
      if (stopped || busy || document.hidden) return next()
      busy = true
      try {
        const cursorParam = lastCursor.current ? `&cx=${lastCursor.current.x}&cy=${lastCursor.current.y}` : ''
        const res = await fetch(`/api/whiteboard/shared?${scopeQs}${cursorParam}`, { cache: 'no-store' })
        if (stopped) return
        if (res.status === 503) {
          onUnavailable()
          return
        }
        if (!res.ok) return
        const data = (await res.json()) as { board?: { doc: unknown; version: number } | null; unavailable?: boolean; you?: SharedActor | null; cursors?: ClientCursor[] }
        if (data.unavailable) return
        if (data.you && actor.staff) setMe(data.you)
        if (data.cursors) setCursors(data.cursors)
        const doc = data.board ? deserializeBoard(data.board.doc) : null
        setCollab(doc?.collaborative === true)
        const v = data.board?.version ?? 0
        const cs = clearState.current
        if (cs.pending && shouldIgnoreServerSnapshot({ clearPending: true, clearVersion: cs.version, snapshotVersion: v, clearedAt: cs.at, now: Date.now() })) {
          setLoaded(true)
          return
        }
        if (cs.pending) clearState.current = { pending: false, version: null, at: 0 }
        const idle = !pending.current.adds.length && !pending.current.removes.length
        if (v !== version.current || !idle) {
          version.current = v
          server.current = doc?.objects ?? []
          recompute()
        }
        setLoaded(true)
      } catch {
        // Network blip: keep drawing locally, try again next tick.
      } finally {
        busy = false
        next()
      }
    }
    void tick()
    return () => {
      stopped = true
      if (t) clearTimeout(t)
    }
  }, [scopeQs, onUnavailable, recompute, actor.staff])

  const canDraw = me.staff || collab

  const onCanvasChange = useCallback(
    (next: BoardObject[]) => {
      const d = diffCanvasChange(shownRef.current, next, actorRef.current)
      if (!d.add.length && !d.remove.length) return
      const room = Math.max(0, MAX_OBJECTS - (shownRef.current.length - d.remove.length))
      const add = d.add.slice(0, room)
      if (add.length < d.add.length) setNotice('The shared board is full. Ask your teacher to clear it.')
      const q = queue.current
      const p = pending.current
      for (const o of add) {
        p.adds.push({ obj: o, sentAt: null })
        q.add.push(o)
      }
      for (const id of d.remove) {
        const unsent = q.add.findIndex((o) => o.id === id)
        if (unsent >= 0) {
          q.add.splice(unsent, 1) // never reached the server: just forget it
          p.adds = p.adds.filter((a) => a.obj.id !== id)
        } else {
          p.removes.push({ id, sentAt: null })
          q.remove.push(id)
        }
      }
      recompute()
      schedule()
    },
    [recompute, schedule],
  )

  const mineLeft = lastOwnObjectId(shown, me)
  const onUndo = () => {
    const id = lastOwnObjectId(shownRef.current, actorRef.current)
    if (id) onCanvasChange(shownRef.current.filter((o) => o.id !== id))
  }
  const doClear = () => {
    clearEpoch.current += 1
    clearState.current = { pending: true, version: null, at: Date.now() }
    queue.current = { add: [], remove: [], clear: true }
    pending.current = emptyPending()
    server.current = []
    recompute()
    schedule()
  }
  const onClear = () => {
    if (me.staff) {
      setShowClearConfirm(true)
    } else {
      onCanvasChange(shownRef.current.filter((o) => o.by !== actorRef.current.by))
    }
  }

  async function toggleCollab() {
    const next = !collab
    setCollab(next)
    try {
      const res = await post({ collaborative: next, locked: !next })
      if (res.status === 503) return onUnavailable()
      if (!res.ok) throw new Error('failed')
      setNotice(null)
    } catch {
      setCollab(!next)
      setNotice('That could not be changed. Try again.')
    }
  }

  const handleInsertImage = async (file: File) => {
    if (!canDraw) return
    try {
      const imageObj = await processImageFile(file, 300, 200)
      onCanvasChange([...shownRef.current, imageObj])
    } catch (err) {
      console.error('Failed to insert image:', err)
      setNotice('Failed to load image. Please try another image file.')
    }
  }

  const participants = sharedParticipants(shown)
  const status = collab ? 'Everyone can draw here' : 'Collaboration is off'

  return (
    <div className="space-y-2" data-testid="shared-board">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold sm:px-3 sm:py-1 ${collab ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'bg-[var(--bg-soft)] text-slate-600'}`}
          >
            <Users aria-hidden className="hidden h-3.5 w-3.5 sm:block" />
            <span className="sm:hidden">{collab ? 'Collaboration on' : 'Collaboration off'}</span>
            <span className="hidden sm:inline">{status}</span>
          </span>
          {participants.length > 1 && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-slate-600 sm:hidden">
              <Users aria-hidden className="h-3 w-3" />
              {participants.length} contributors
            </span>
          )}
          {!collab && !me.staff && <span className="text-xs text-slate-500">Your teacher can turn it on.</span>}
          {!collab && me.staff && <span className="text-xs text-slate-500">Turn it on so students and parents can draw with you.</span>}
        </div>
        {me.staff && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={collab}
              onClick={toggleCollab}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${collab ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100'}`}
            >
              {collab ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />} <span>{collab ? "Student Drawing: Allowed" : "Drawing Frozen (Teacher Only)"}</span>
            </button>
            <span className="text-xs text-slate-500">Click to freeze/unfreeze student drawing while presenting.</span>
            {onSwitchView && (
              <button type="button" onClick={() => onSwitchView('grid')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-[var(--bg-soft)]">
                Student Grid View →
              </button>
            )}
          </div>
        )}
      </div>
      {participants.length > 0 && (
        <ul className={`${participants.length > 1 ? 'hidden sm:flex' : 'flex'} flex-wrap items-center gap-1.5`} aria-label="People drawing">
          {participants.map((p) => (
            <li key={p.by} className="flex items-center gap-1.5 rounded-full border bg-white px-2 py-0.5 text-xs font-medium text-[var(--navy)]" style={{ borderColor: p.color }}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: sharedAuthorColor(p.by) }} />
              {p.by === me.by ? `${p.name} (you)` : p.name}
            </li>
          ))}
        </ul>
      )}
      {!me.staff && !collab && loaded && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          <Lock className="h-3.5 w-3.5" /> <span>Teacher is presenting — student drawing is paused</span>
        </div>
      )}
      {notice && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {notice}
        </p>
      )}
      <WhiteboardToolbar
        tool={tool}
        setTool={setTool}
        color={color}
        setColor={setColor}
        width={width}
        setWidth={setWidth}
        zoom={zoom}
        setZoom={setZoom}
        canUndo={canDraw && mineLeft !== null}
        canRedo={false}
        onUndo={onUndo}
        onRedo={() => undefined}
        onClear={onClear}
        onInsertImage={handleInsertImage}
        disabled={!canDraw}
      />
      <BoardCanvas
        objects={shown}
        template="blank"
        tool={tool}
        color={color}
        width={width}
        zoom={zoom}
        onZoomChange={setZoom}
        readOnly={!canDraw}
        showAuthors
        cursors={cursors}
        onCursorMove={(x, y) => { lastCursor.current = { x, y } }}
        onChange={onCanvasChange}
        className="min-h-[640px] h-[calc(100vh-190px)]"
      />
      {!loaded && <p className="text-xs text-slate-500">Loading the shared board...</p>}
      {showClearConfirm && (
        <ClearSharedBoardModal
          onConfirm={() => { doClear(); setShowClearConfirm(false) }}
          onClose={() => setShowClearConfirm(false)}
        />
      )}
    </div>
  )
}

function ClearSharedBoardModal({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Clear shared board">
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--navy)]">Clear Shared Board?</h2>
        </div>
        <p className="text-sm text-slate-600">Are you sure you want to clear the shared board for everyone? All participant drawings will be cleared.</p>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-colors">Cancel</button>
          <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 px-3 text-sm font-semibold text-white transition-colors" onClick={onConfirm}>Clear for Everyone</button>
        </div>
      </div>
    </div>
  )
}
