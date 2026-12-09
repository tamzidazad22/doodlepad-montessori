'use client'

import React from 'react'

export interface BrandLoaderProps {
  /** Optional primary loading message (e.g. "Loading schools…", "Checking access…") */
  message?: string
  /** Optional secondary subtitle text providing additional context */
  submessage?: string
  /** Visual scale of the animated mark and typography */
  size?: 'sm' | 'md' | 'lg'
  /** Color theme variant */
  variant?: 'light' | 'dark' | 'transparent'
  /** When true, centers with full viewport/container height (min-h-[60vh]) */
  fullPage?: boolean
  /** Optional additional class names applied to the container */
  className?: string
}

const SIZE_CONFIGS = {
  sm: {
    container: 'w-12 h-12',
    markWidth: 36,
    markHeight: 32,
    ripple1: 'inset-0.5',
    ripple2: '-inset-1',
    messageClass: 'text-xs font-medium',
    submessageClass: 'text-[11px]',
    gap: 'gap-2.5',
  },
  md: {
    container: 'w-20 h-20',
    markWidth: 54,
    markHeight: 48,
    ripple1: 'inset-1',
    ripple2: '-inset-2',
    messageClass: 'text-sm font-semibold',
    submessageClass: 'text-xs',
    gap: 'gap-3.5',
  },
  lg: {
    container: 'w-28 h-28',
    markWidth: 76,
    markHeight: 68,
    ripple1: 'inset-2',
    ripple2: '-inset-3',
    messageClass: 'text-base font-semibold',
    submessageClass: 'text-sm',
    gap: 'gap-4',
  },
} as const

const LOADER_STYLES = `
@keyframes doodlepadFloat {
  0%, 100% {
    transform: translateY(0px) scale(1);
  }
  50% {
    transform: translateY(-3.5px) scale(1.025);
  }
}

@keyframes doodlepadGlow {
  0%, 100% {
    filter: drop-shadow(0 0 4px rgba(16, 185, 129, 0.25));
  }
  50% {
    filter: drop-shadow(0 0 12px rgba(16, 185, 129, 0.45));
  }
}

@keyframes doodlepadRipple {
  0% {
    transform: scale(0.8);
    opacity: 0.65;
  }
  50% {
    opacity: 0.3;
  }
  100% {
    transform: scale(1.4);
    opacity: 0;
  }
}

@keyframes doodlepadDot {
  0%, 20% {
    opacity: 0.2;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px);
  }
  80%, 100% {
    opacity: 0.2;
    transform: translateY(0);
  }
}

.brand-loader-mark {
  animation: doodlepadFloat 3s ease-in-out infinite;
  transform-origin: center;
}

.brand-loader-book {
  animation: doodlepadGlow 2.2s ease-in-out infinite;
  transform-origin: center;
}

.brand-loader-ripple-1 {
  animation: doodlepadRipple 2.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.brand-loader-ripple-2 {
  animation: doodlepadRipple 2.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  animation-delay: 1.3s;
}

.brand-loader-dot-1 {
  animation: doodlepadDot 1.4s infinite;
}

.brand-loader-dot-2 {
  animation: doodlepadDot 1.4s infinite;
  animation-delay: 0.2s;
}

.brand-loader-dot-3 {
  animation: doodlepadDot 1.4s infinite;
  animation-delay: 0.4s;
}

@media (prefers-reduced-motion: reduce) {
  .brand-loader-mark,
  .brand-loader-book,
  .brand-loader-ripple-1,
  .brand-loader-ripple-2,
  .brand-loader-dot-1,
  .brand-loader-dot-2,
  .brand-loader-dot-3 {
    animation: none !important;
  }
}
`

/**
 * Doodlepad signature animated brand loading component.
 * Features the signature house-and-emerald-book mark with breathing float,
 * radiant emerald glow pulse, expanding ripple rings, and rhythmic typography.
 */
export function BrandLoader({
  message,
  submessage,
  size = 'md',
  variant = 'light',
  fullPage = false,
  className = '',
}: BrandLoaderProps) {
  const config = SIZE_CONFIGS[size] || SIZE_CONFIGS.md
  const isDark = variant === 'dark'
  const houseStroke = isDark ? '#FFFFFF' : '#0F172A'
  const bookStroke = '#10B981'

  // Variant typography colors
  const messageColor = isDark
    ? 'text-slate-100'
    : 'text-slate-600'
  const submessageColor = isDark
    ? 'text-slate-400'
    : 'text-slate-500'

  // Variant background colors for fullPage
  const bgClass = fullPage
    ? isDark
      ? 'bg-[#0F172A]'
      : variant === 'transparent'
        ? 'bg-transparent'
        : 'bg-[#F8FAFC]'
    : ''

  // Ellipsis detection for smooth rhythmic animated dots
  const hasTrailingEllipsis = message ? /[.…]{1,3}$/.test(message) : false
  const displayMessage = message ? message.replace(/[.…]{1,3}$/, '') : ''

  const baseContainerClasses = fullPage
    ? `flex min-h-[60vh] w-full flex-col items-center justify-center p-6 ${bgClass}`
    : 'flex flex-col items-center justify-center p-2'

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message || 'Loading Doodlepad'}
      className={`${baseContainerClasses} ${config.gap} ${className}`.trim()}
    >
      <style dangerouslySetInnerHTML={{ __html: LOADER_STYLES }} />

      {/* Animated Icon Mark & Concentric Ripples */}
      <div className={`relative flex items-center justify-center ${config.container}`}>
        {/* Ripple Rings */}
        <div
          aria-hidden="true"
          className={`brand-loader-ripple-1 absolute rounded-full border pointer-events-none ${
            isDark
              ? 'border-emerald-400/25 bg-emerald-400/10'
              : 'border-emerald-500/25 bg-emerald-500/10'
          } ${config.ripple1}`}
        />
        <div
          aria-hidden="true"
          className={`brand-loader-ripple-2 absolute rounded-full border pointer-events-none ${
            isDark
              ? 'border-emerald-400/15'
              : 'border-emerald-500/15'
          } ${config.ripple2}`}
        />

        {/* Doodlepad House and Book Mark */}
        <svg
          width={config.markWidth}
          height={config.markHeight}
          viewBox="0 0 180 160"
          fill="none"
          aria-hidden="true"
          className="brand-loader-mark shrink-0 relative z-10 overflow-visible"
        >
          {/* House outline */}
          <path
            d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88"
            stroke={houseStroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10 114Q10 130 27 130H63"
            stroke={houseStroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Emerald Book with Radiant Pulse */}
          <path
            className="brand-loader-book"
            d="M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z"
            stroke={bookStroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Typography with Rhythmic Ellipsis */}
      {(message || submessage) && (
        <div className="flex flex-col items-center justify-center text-center max-w-sm px-4">
          {message && (
            <p className={`${config.messageClass} ${messageColor} tracking-tight`}>
              <span>{displayMessage}</span>
              {hasTrailingEllipsis ? (
                <span className="inline-flex tracking-widest ml-0.5" aria-hidden="true">
                  <span className="brand-loader-dot-1">.</span>
                  <span className="brand-loader-dot-2">.</span>
                  <span className="brand-loader-dot-3">.</span>
                </span>
              ) : null}
            </p>
          )}
          {submessage && (
            <p className={`mt-1 ${config.submessageClass} ${submessageColor} leading-relaxed`}>
              {submessage}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** Alias for BrandLoader */
export const DoodlepadLoader = BrandLoader

export default BrandLoader
