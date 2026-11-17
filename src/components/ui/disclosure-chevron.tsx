import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Expand/collapse indicator. Points right when closed and rotates to point
 * down when open. Decorative: put aria-expanded on the toggling button.
 */
export function DisclosureChevron({
  open,
  className,
}: {
  open: boolean
  className?: string
}) {
  return (
    <ChevronRight
      aria-hidden="true"
      className={cn(
        'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150',
        open && 'rotate-90 text-slate-700',
        className,
      )}
    />
  )
}
