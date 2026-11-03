import type { ReactNode } from 'react'

/** Shared frame for the parent portal pages: amber eyebrow, title, one reading column. */
export function PortalPage({
  title,
  subtitle,
  school,
  children,
}: {
  title: string
  subtitle?: string
  /** When given, the school's logo and name lead the page. */
  school?: { name: string; logoUrl: string | null }
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-10 md:py-11">
      <div className="flex items-center gap-3">
        {school?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={school.logoUrl} alt="" className="h-9 w-auto max-w-[140px] object-contain" />
        )}
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-amber-800">
          {school?.name ? `${school.name} · Family portal` : 'Family portal'}
        </p>
      </div>
      <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--navy)] md:text-3xl">
        {title}
      </h1>
      {subtitle && <p className="mt-0.5 text-[var(--slate)]">{subtitle}</p>}
      <div className="mt-8">{children}</div>
    </div>
  )
}

const PALETTE = ['#3B82F6', '#8B5CF6', '#0E9E72', '#E11D48', '#0891B2']
export const childColor = (index: number) => PALETTE[index % PALETTE.length]

export function ChildAvatar({
  first,
  last,
  index,
  size = 44,
}: {
  first: string
  last: string
  index: number
  size?: number
}) {
  return (
    <div
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white"
      style={{ width: size, height: size, background: childColor(index), fontSize: size * 0.32 }}
    >
      {(first[0] ?? '') + (last[0] ?? '')}
    </div>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white px-6 py-10 text-center text-sm text-[var(--slate)]">
      {children}
    </div>
  )
}
