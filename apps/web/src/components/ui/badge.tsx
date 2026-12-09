import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center min-h-[24px] rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-tight transition-colors',
  {
    variants: {
      variant: {
        default: 'border-emerald-300 bg-emerald-50 text-emerald-800',
        success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
        navy: 'border-[var(--navy)] bg-white text-[var(--navy)]',
        secondary: 'border-slate-200 bg-[var(--bg-soft)] text-slate-700',
        warning: 'border-amber-300 bg-amber-50 text-amber-800',
        destructive: 'border-red-300 bg-red-50 text-red-800',
        outline: 'border-[var(--line)] text-slate-700',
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
