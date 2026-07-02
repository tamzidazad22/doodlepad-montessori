import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
        secondary: 'border-transparent bg-[var(--bg-soft)] text-[var(--slate)]',
        success: 'border-transparent bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
        warning: 'border-transparent bg-yellow-100 text-yellow-700',
        destructive: 'border-transparent bg-red-100 text-red-700',
        outline: 'border-[var(--line)] text-[var(--slate)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
