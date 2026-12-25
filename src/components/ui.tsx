import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../lib/utils'

const buttonVariants = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50', {
  variants: {
    variant: {
      default: 'bg-[var(--primary)] text-white shadow-sm hover:bg-[#78578F]',
      secondary: 'bg-[var(--lavender)] text-[var(--ink)] hover:bg-[#E9E0EF]',
      outline: 'border border-[var(--line)] bg-white text-[var(--ink)] hover:bg-[var(--surface-soft)]',
      ghost: 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]',
    },
    size: {
      default: 'h-11 px-5',
      sm: 'h-9 px-3.5 text-xs',
      icon: 'size-10',
    },
  },
  defaultVariants: { variant: 'default', size: 'default' },
})

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean }
export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button'
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-3xl border border-[var(--line)] bg-white shadow-[0_8px_30px_rgba(48,45,53,0.035)]', className)} {...props} />
}

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center rounded-full bg-[var(--lavender)] px-3 py-1 text-xs font-semibold text-[var(--primary)]', className)} {...props} />
}
