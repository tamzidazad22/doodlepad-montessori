import type { CSSProperties } from 'react'

type LogoProps = {
  /** default = navy on light; reversed = white on dark. Book stays emerald in both. */
  variant?: 'default' | 'reversed'
  /** Render just the house-and-book mark, no wordmark. */
  markOnly?: boolean
  /** Pixel height of the mark; the wordmark scales to match. */
  height?: number
  className?: string
}

/**
 * Doodlepad Montessori logo — the approved "1E fine line" system.
 * Mark is inline SVG (navy house + deep cassis book); the wordmark is live text
 * in Plus Jakarta Sans so it always matches the product font.
 */
export function Logo({
  variant = 'default',
  markOnly = false,
  height = 36,
  className = '',
}: LogoProps) {
  const house = variant === 'reversed' ? '#FFFFFF' : '#0F172A'
  const wordColor = variant === 'reversed' ? '#FFFFFF' : '#0F172A'
  const subColor = variant === 'reversed' ? 'rgba(255,255,255,0.72)' : '#64748B'
  const markWidth = Math.round((height * 180) / 160)

  const wordStyle: CSSProperties = {
    fontSize: Math.round(height * 0.62),
    lineHeight: 1,
    letterSpacing: '-0.03em',
    color: wordColor,
    textAlign: 'left',
  }
  const subStyle: CSSProperties = {
    fontSize: Math.round(height * 0.185),
    lineHeight: 1,
    letterSpacing: '0.34em',
    marginTop: Math.round(height * 0.1),
    color: subColor,
    textAlign: 'left',
  }

  return (
    <span
      role="img"
      aria-label="Doodlepad Montessori"
      className={`inline-flex items-center ${className}`}
      style={{ gap: Math.round(height * 0.28) }}
    >
      <svg
        width={markWidth}
        height={height}
        viewBox="0 -8 180 160"
        fill="none"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        <path
          d="M10 114V55Q10 44 20 37L69 4Q78-2 87 4L136 37Q146 44 146 55V88"
          stroke={house}
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10 114Q10 130 27 130H63"
          stroke={house}
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M79 106Q99 96 119 106V144Q99 134 79 144V106ZM119 106Q139 96 159 106V144Q139 134 119 144V106Z"
          stroke="#701A75"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!markOnly && (
        <span className="flex flex-col justify-center items-start text-left">
          <span className="font-extrabold text-left" style={wordStyle}>
            Doodlepad
          </span>
          <span className="font-bold text-left" style={subStyle}>
            MONTESSORI
          </span>
        </span>
      )}
    </span>
  )
}

export default Logo
