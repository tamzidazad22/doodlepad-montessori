'use client'

import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react'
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
    },
    []
  )

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Floating notification container in bottom-right corner */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 pointer-events-none px-4 sm:px-0 font-['Plus_Jakarta_Sans',sans-serif]"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const { title, description, type = 'info', durationMs = 4000 } = item
  const [isExiting, setIsExiting] = useState(false)

  const handleDismiss = useCallback(() => {
    setIsExiting(true)
    setTimeout(onDismiss, 180)
  }, [onDismiss])

  useEffect(() => {
    if (durationMs > 0) {
      const exitTimer = setTimeout(() => {
        setIsExiting(true)
      }, Math.max(0, durationMs - 180))

      const dismissTimer = setTimeout(() => {
        onDismiss()
      }, durationMs)

      return () => {
        clearTimeout(exitTimer)
        clearTimeout(dismissTimer)
      }
    }
  }, [durationMs, onDismiss])

  const iconConfig = {
    success: {
      Icon: CheckCircle2,
      iconColor: 'text-[var(--emerald-dark,#0E9E72)]',
      badgeBg: 'bg-[var(--emerald-tint,rgba(16,185,129,0.13))] border-emerald-200/80',
      accentBorder: 'border-l-[3px] border-l-[var(--emerald,#10B981)]',
    },
    info: {
      Icon: Info,
      iconColor: 'text-sky-600',
      badgeBg: 'bg-sky-50 border-sky-200/80',
      accentBorder: 'border-l-[3px] border-l-sky-500',
    },
    warning: {
      Icon: AlertTriangle,
      iconColor: 'text-amber-600',
      badgeBg: 'bg-amber-50 border-amber-200/80',
      accentBorder: 'border-l-[3px] border-l-amber-500',
    },
    error: {
      Icon: AlertCircle,
      iconColor: 'text-rose-600',
      badgeBg: 'bg-rose-50 border-rose-200/80',
      accentBorder: 'border-l-[3px] border-l-rose-500',
    },
  }[type]

  const { Icon, iconColor, badgeBg, accentBorder } = iconConfig

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-start gap-3 rounded-[13px] border border-[var(--line,#E2E8F0)] ${accentBorder} bg-[var(--card,#FFFFFF)] p-3.5 shadow-xl backdrop-blur-md transition-all duration-200 ease-out font-['Plus_Jakarta_Sans',sans-serif] ${
        isExiting
          ? 'opacity-0 translate-y-2 scale-95 duration-150'
          : 'opacity-100 translate-y-0 scale-100 animate-in fade-in slide-in-from-bottom-2 duration-150'
      }`}
    >
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${badgeBg} ${iconColor}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-semibold text-[var(--navy,#0F172A)]">{title}</p>
        {description && <p className="mt-0.5 text-xs text-[var(--slate,#64748B)] leading-relaxed">{description}</p>}
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="rounded-lg p-1 text-[var(--slate,#64748B)] hover:bg-[var(--bg-soft,#F1F5F9)] hover:text-[var(--navy,#0F172A)] transition"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
