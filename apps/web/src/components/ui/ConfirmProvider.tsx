'use client'

import React, { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect } from 'react'
import { Trash2, AlertTriangle, Info } from 'lucide-react'

export type ConfirmOptions = {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'warning' | 'info' | 'destructive'
}

type ConfirmContextValue = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmContextValue | null>(null)

export function useConfirm(): ConfirmContextValue {
  const ctx = useContext(ConfirmContext)
  if (!ctx) return (opts) => Promise.resolve(window.confirm(opts.title))
  return ctx
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const resolveRef = useRef<((v: boolean) => void) | null>(null)

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    if (resolveRef.current) {
      resolveRef.current(false)
    }
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve
      setState({ ...options, resolve })
    })
  }, [])

  const handleConfirm = useCallback(() => {
    resolveRef.current?.(true)
    resolveRef.current = null
    setState(null)
  }, [])

  const handleCancel = useCallback(() => {
    resolveRef.current?.(false)
    resolveRef.current = null
    setState(null)
  }, [])

  useEffect(() => {
    if (!state) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [state, handleCancel])

  const value = useMemo(() => confirm, [confirm])

  const variant = (state?.variant === 'destructive' ? 'danger' : state?.variant) ?? 'warning'

  const iconConfig = {
    danger: {
      Icon: Trash2,
      badge: 'bg-rose-50 border border-rose-200 text-rose-600',
    },
    warning: {
      Icon: AlertTriangle,
      badge: 'bg-amber-50 border border-amber-200 text-amber-600',
    },
    info: {
      Icon: Info,
      badge: 'bg-sky-50 border border-sky-200 text-sky-600',
    },
  }[variant]

  const confirmButtonStyle = {
    danger: 'rounded-[10px] bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors',
    warning: 'rounded-[10px] bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors',
    info: 'rounded-[10px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--navy)]/90 transition-colors',
  }[variant]

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={handleCancel}
        >
          <div
            className="w-full max-w-sm rounded-[16px] border border-[var(--line,#E2E8F0)] bg-[var(--card,#FFFFFF)] p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconConfig.badge}`}>
                <iconConfig.Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="confirm-dialog-title" className="text-base font-bold text-[var(--navy,#0F172A)]">
                  {state.title}
                </h3>
                {state.description && (
                  <p className="mt-1 text-xs text-[var(--slate,#64748B)] leading-relaxed">
                    {state.description}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2.5 mt-5 justify-end">
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-[10px] border border-[var(--line)] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {state.cancelLabel ?? 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className={confirmButtonStyle}
              >
                {state.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
