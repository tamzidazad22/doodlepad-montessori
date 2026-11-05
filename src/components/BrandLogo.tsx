type BrandLogoProps = {
  className?: string
  descriptor?: boolean
  inverted?: boolean
  size?: 'xs' | 'sm' | 'md' | 'lg'
}

const sizes = {
  xs: { icon: 'h-6 w-6', word: 'text-base', descriptor: 'text-[5px] tracking-[0.22em]' },
  sm: { icon: 'h-9 w-9', word: 'text-xl', descriptor: 'text-[6px] tracking-[0.24em]' },
  md: { icon: 'h-11 w-11', word: 'text-2xl', descriptor: 'text-[7px] tracking-[0.25em]' },
  lg: { icon: 'h-14 w-14', word: 'text-3xl', descriptor: 'text-[9px] tracking-[0.26em]' },
} as const

export function BrandLogo({
  className = '',
  descriptor = true,
  inverted = false,
  size = 'md',
}: BrandLogoProps) {
  const scale = sizes[size]
  const primary = inverted ? '#FFFFFF' : '#0F172A'

  return (
    <span
      role="img"
      aria-label="Doodlepad Microschools"
      className={`inline-flex items-center gap-2.5 ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 220 220" className={`${scale.icon} shrink-0`}>
        <path d="M22 72L103 18V84L56 116V158L103 184V205L22 166Z" fill={primary} />
        <path d="M198 72L117 18V84L164 116V158L117 184V205L198 166Z" fill="#10B981" />
      </svg>
      <span className="flex flex-col items-start leading-none">
        <span
          className={`${scale.word} font-bold tracking-[-0.045em] ${inverted ? 'text-white' : 'text-[var(--navy)]'}`}
        >
          Doodlepad
        </span>
        {descriptor && (
          <span
            className={`mt-1 font-bold ${scale.descriptor} ${inverted ? 'text-[var(--emerald)]' : 'text-[var(--emerald-dark)]'}`}
          >
            MICROSCHOOLS
          </span>
        )}
      </span>
    </span>
  )
}
