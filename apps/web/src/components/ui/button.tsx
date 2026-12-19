import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-[7px] text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--navy)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--navy)] text-white border-2 border-[var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        accent:
          'bg-[#701A75] text-white border-2 border-[var(--navy)] hover:bg-[#581C87] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        cassis:
          'bg-[#701A75] text-white border-2 border-[var(--navy)] hover:bg-[#581C87] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        emerald:
          'bg-[#701A75] text-white border-2 border-[var(--navy)] hover:bg-[#581C87] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        outline:
          'bg-white text-[var(--navy)] border-2 border-[var(--navy)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        secondary:
          'border border-[var(--line)] bg-white text-[var(--navy)] hover:border-[var(--navy)] hover:bg-[var(--bg-soft)] transition-all',
        destructive:
          'bg-red-600 text-white border-2 border-red-800 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#991b1b] active:translate-x-0 active:translate-y-0 active:shadow-none transition-all',
        ghost:
          'text-[var(--slate)] hover:text-[var(--navy)] hover:bg-[var(--bg-soft)] transition-all',
        link:
          'text-[#701A75] underline-offset-4 hover:underline shadow-none',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-12 px-6 text-base',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
