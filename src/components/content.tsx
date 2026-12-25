import type { ReactNode } from 'react'
import { ArrowRight, CircleHelp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../lib/utils'
import { Card } from './ui'

export function SectionCard({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <Card className={cn('p-5 sm:p-6', className)}><div className="mb-5 flex items-start justify-between gap-4"><div><h2 className="font-heading text-base font-semibold tracking-tight">{title}</h2>{description && <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{description}</p>}</div>{action}</div>{children}</Card>
}

export function MetricCard({ label, value, unit, icon, detail = 'Not yet recorded', tone = 'lavender' }: { label: string; value: string; unit?: string; detail?: string; icon: ReactNode; tone?: 'lavender' | 'rose' | 'sage' | 'blue' }) {
  return <Card className="p-4 sm:p-5"><div className="mb-5 flex items-center justify-between"><span className="text-xs font-medium text-[var(--muted)]">{label}</span><span className={cn('flex size-9 items-center justify-center rounded-xl', {
    lavender: 'bg-[var(--lavender)] text-[var(--primary)]', rose: 'bg-[var(--rose-soft)] text-[#B7607E]', sage: 'bg-[var(--sage-soft)] text-[#698264]', blue: 'bg-[var(--blue-soft)] text-[#5C829F]',
  }[tone])}>{icon}</span></div><div className="flex items-baseline gap-1.5"><span className="font-heading text-2xl font-semibold tracking-tight text-[var(--ink)]">{value}</span>{unit && <span className="text-xs text-[var(--muted)]">{unit}</span>}</div><p className="mt-2 text-[11px] text-[var(--muted)]">{detail}</p></Card>
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="flex min-h-[170px] flex-col items-center justify-center px-4 py-8 text-center">
    {icon && <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-[var(--surface-soft)] text-[var(--primary)]">{icon}</div>}
    <h3 className="font-heading text-sm font-semibold">{title}</h3><p className="mt-1.5 max-w-sm text-xs leading-5 text-[var(--muted)]">{description}</p>{action && <div className="mt-4">{action}</div>}
  </div>
}

export function ChartCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <SectionCard title={title} description={description}>{children}</SectionCard>
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:text-[#6F4F85]">{children}<ArrowRight size={14} /></Link>
}

export function Notice({ children }: { children: ReactNode }) {
  return <div className="flex gap-2 rounded-xl bg-[var(--surface-soft)] px-3 py-2.5 text-[11px] leading-5 text-[var(--muted)]"><CircleHelp size={15} className="mt-0.5 shrink-0 text-[var(--primary)]" />{children}</div>
}
