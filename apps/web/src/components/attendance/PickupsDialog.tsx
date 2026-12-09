'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { pickupRelationshipLabel, type AuthorizedPickup } from '@/lib/authorized-pickups'

/**
 * Read-only viewer door-tablet staff open to see who may collect a child, for safe handoffs.
 * Loads the student's family-authorized pickups from the pickups API.
 */
export function PickupsDialog({
  studentId,
  studentName,
  open,
  onOpenChange,
}: {
  studentId: string
  studentName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [pickups, setPickups] = useState<AuthorizedPickup[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    ;(async () => {
      try {
        const res = await fetch(`/api/parents/pickups?student_id=${encodeURIComponent(studentId)}`)
        if (res.ok) {
          const data = await res.json()
          if (active) setPickups(Array.isArray(data.pickups) ? data.pickups : [])
        }
      } catch {
        // Quiet fail; shows the empty state.
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [open, studentId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Authorized pickups — {studentName}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <p className="text-sm text-[var(--slate)]">Loading authorized pickups…</p>
        ) : pickups.length === 0 ? (
          <p className="rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
            No authorized pickups on file for this child. Only release to a parent or guardian.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)]">
            {pickups.map((pickup) => (
              <li key={pickup.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--navy)]">{pickup.name}</span>
                  <span className="rounded-md bg-[var(--bg-soft)] px-2 py-0.5 text-xs font-medium text-[var(--slate)]">
                    {pickupRelationshipLabel(pickup.relationship)}
                  </span>
                  {pickup.is_emergency_contact && (
                    <span className="rounded-md bg-[var(--emerald-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                      Emergency Contact
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-[var(--slate)]">
                  {pickup.phone || 'No phone on file'}
                </p>
                {pickup.notes && <p className="mt-1 text-xs text-[var(--slate)]">{pickup.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
