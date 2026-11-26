'use client'

import React from 'react'
import { Trash2, AlertCircle } from 'lucide-react'

export interface DeleteConfirmModalProps {
  isOpen: boolean
  canDeleteForEveryone: boolean
  onClose: () => void
  onConfirm: (scope: 'all' | 'me') => void
}

export default function DeleteConfirmModal({
  isOpen,
  canDeleteForEveryone,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h3 id="delete-modal-title" className="text-sm font-bold text-[var(--navy)]">
              Delete message?
            </h3>
            <p className="mt-0.5 text-xs text-[var(--slate)]">
              This message will be removed from your view.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {canDeleteForEveryone ? (
            <>
              <button
                type="button"
                onClick={() => onConfirm('all')}
                className="w-full rounded-[10px] bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
              >
                Delete for everyone
              </button>
              <button
                type="button"
                onClick={() => onConfirm('me')}
                className="w-full rounded-[10px] border border-[var(--line)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
              >
                Delete for me
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onConfirm('me')}
              className="w-full rounded-[10px] bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
            >
              Delete for me
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-[10px] border border-transparent px-4 py-2 text-xs font-semibold text-[var(--slate)] transition-colors hover:bg-gray-100 hover:text-[var(--navy)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
