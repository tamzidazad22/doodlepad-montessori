'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Loader2, Archive, AlertCircle } from 'lucide-react'
import { validateClass, type SchoolClass } from '@/lib/classes'

export interface DeleteClassDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolClass: SchoolClass | null
  onDeleted: (classId: string) => void
  onArchiveInstead?: (classId: string) => void
}

export default function DeleteClassDialog({
  open,
  onOpenChange,
  schoolClass,
  onDeleted,
  onArchiveInstead,
}: DeleteClassDialogProps) {
  const [deleting, setDeleting] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [error, setError] = useState('')

  if (!schoolClass) return null

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setError('')
      setDeleting(false)
      setArchiving(false)
    }
    onOpenChange(nextOpen)
  }

  const handleDelete = async () => {
    if (!schoolClass || deleting || archiving) return
    setDeleting(true)
    setError('')

    try {
      const res = await fetch(`/api/classes?id=${encodeURIComponent(schoolClass.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete class.')
      }

      onDeleted(schoolClass.id)
      handleOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete class. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  const handleArchive = async () => {
    if (!schoolClass || deleting || archiving) return
    setArchiving(true)
    setError('')

    try {
      if (onArchiveInstead) {
        await onArchiveInstead(schoolClass.id)
      } else {
        const payload = validateClass({
          ...schoolClass,
          archived: true,
        })
        const res = await fetch('/api/classes', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            id: schoolClass.id,
            version: schoolClass.version,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Failed to archive class.')
        }
      }
      handleOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive class. Please try again.')
    } finally {
      setArchiving(false)
    }
  }

  const isAlreadyArchived = schoolClass.archived

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="items-start text-left">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-lg font-bold text-[var(--navy)]">
            Delete Class
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 leading-relaxed pt-1">
            Are you sure you want to delete <strong className="text-[var(--navy)]">{schoolClass.name}</strong>? This will permanently remove the class cohort and its scheduled sessions. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {!isAlreadyArchived && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-950">
              <Archive className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>Archive instead</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Want to keep past records? Archiving hides the class from active schedules while preserving student history.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-[var(--line)]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={deleting || archiving}
            onClick={() => handleOpenChange(false)}
            className="text-xs"
          >
            Cancel
          </Button>

          {!isAlreadyArchived && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={deleting || archiving}
              onClick={handleArchive}
              className="text-xs"
            >
              {archiving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Archiving...
                </>
              ) : (
                'Archive instead'
              )}
            </Button>
          )}

          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deleting || archiving}
            onClick={handleDelete}
            className="text-xs"
          >
            {deleting ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete class'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
