'use client'

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { CheckCircle2, Info, AlertTriangle, AlertCircle, X } from 'lucide-react'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

export interface ToastOptions {
  title: string
  description?: string
  type?: ToastType
  durationMs?: number
}

export interface ToastItem extends ToastOptions {
  id: string
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    return {
      toast: () => {},
      dismiss: () => {},
    }
  }
  return context
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    ({ title, description, type = 'info', durationMs = 4000 }: ToastOptions) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const newItem: ToastItem = { id, title, description, type, durationMs }

      setToasts((prev) => [...prev, newItem])

      if (durationMs > 0) {
        setTimeout(() => {
          dismiss(id)
        }, durationMs)
      }
    },
    [dismiss]
  )

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Floating notification container in bottom-right corner */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const { title, description, type = 'info' } = item

  const iconConfig = {
    success: {
      Icon: CheckCircle2,
      iconColor: 'text-emerald-600',
      badgeBg: 'bg-emerald-50 border-emerald-100',
    },
    info: {
      Icon: Info,
      iconColor: 'text-sky-600',
      badgeBg: 'bg-sky-50 border-sky-100',
    },
    warning: {
      Icon: AlertTriangle,
      iconColor: 'text-amber-600',
      badgeBg: 'bg-amber-50 border-amber-100',
    },
    error: {
      Icon: AlertCircle,
      iconColor: 'text-rose-600',
      badgeBg: 'bg-rose-50 border-rose-100',
    },
  }[type]

  const { Icon, iconColor, badgeBg } = iconConfig

  return (
    <div
      role="status"
      className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xl backdrop-blur-md transition-all duration-200 animate-in fade-in slide-in-from-bottom-2"
    >
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${badgeBg} ${iconColor}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        {description && <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{description}</p>}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
