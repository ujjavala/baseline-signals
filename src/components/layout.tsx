import type { ReactNode } from 'react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  Activity, CalendarDays, Camera, HeartPulse, House, Lightbulb,
  FileText, Menu, Settings, ShieldCheck, X,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { useRecords } from '../stores/records'
import { Button } from './ui'

const navigation = [
  { label: 'Overview', to: '/', icon: House },
  { label: 'SmartSpectra', to: '/heart-health', icon: HeartPulse },
  { label: 'My cycle', to: '/my-cycle', icon: CalendarDays },
  { label: 'Wellbeing', to: '/wellbeing', icon: Activity },
  { label: 'Insights', to: '/insights', icon: Lightbulb },
  { label: 'Reports', to: '/reports', icon: FileText },
]

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const hasDemo = useRecords((state) => state.records.some((record) => record.isDemo))
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--ink)]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-[var(--line)] bg-white px-5 py-7 lg:flex">
        <Brand />
        <p className="mb-3 mt-12 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">Your space</p>
        <Navigation />
        <div className="mt-auto">
          <div className="mb-5 rounded-2xl bg-[var(--surface-soft)] p-4">
            <div className="mb-2 flex items-center gap-2 text-[var(--primary)]"><ShieldCheck size={16} /><span className="text-xs font-bold">Your privacy matters</span></div>
            <p className="text-xs leading-relaxed text-[var(--muted)]">SmartSpectra powers your signal insights. Camera capture starts only after you consent.</p>
          </div>
          <NavLink to="/settings" className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active')}><Settings size={18} strokeWidth={1.8} />Settings</NavLink>
          <p className="mt-6 px-3 text-[10px] text-[var(--muted)]">CycleWise · A little more in tune</p>
        </div>
      </aside>

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-[var(--line)] bg-[rgba(250,249,247,0.9)] px-5 backdrop-blur-md sm:px-8 lg:px-10">
          <div className="flex items-center gap-3 lg:hidden">
            <Button variant="ghost" size="icon" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</Button>
            <Brand compact />
          </div>
          <p className="hidden text-sm text-[var(--muted)] lg:block">Signals, with your story around them</p>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-[var(--muted)] sm:inline">A private space, just for you</span>
            <div className="flex size-9 items-center justify-center rounded-full bg-[var(--peach-soft)] text-xs font-bold text-[#9A6749]" aria-label="Your profile">CW</div>
          </div>
        </header>
        {hasDemo && <div role="status" className="border-b border-[#F0DDB4] bg-[#FFF7E5] px-5 py-2 text-center text-[11px] font-medium text-[#745C25] sm:px-8 lg:px-10">Fictional demo data is displayed on this page. Demo entries are marked and can be removed in Settings.</div>}

        {menuOpen && <button type="button" className="fixed inset-0 z-20 cursor-default bg-black/20 lg:hidden" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
        <aside className={cn('fixed inset-y-0 left-0 z-30 flex w-[280px] flex-col bg-white px-5 py-7 shadow-xl transition-transform lg:hidden', menuOpen ? 'translate-x-0' : '-translate-x-full')}>
          <div className="flex items-center justify-between"><Brand compact /><Button variant="ghost" size="icon" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={19} /></Button></div>
          <p className="mb-3 mt-10 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">Your space</p>
          <Navigation onNavigate={() => setMenuOpen(false)} />
          <NavLink to="/settings" onClick={() => setMenuOpen(false)} className="nav-item mt-auto"><Settings size={18} />Settings</NavLink>
        </aside>

        <main className="mx-auto w-full max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <NavLink to="/" className="flex items-center gap-3" aria-label="CycleWise home">
    <span className="flex size-10 items-center justify-center rounded-[14px] bg-[var(--primary)] text-white"><HeartPulse size={21} strokeWidth={1.8} /></span>
    <span className={cn('font-heading text-lg font-bold tracking-tight text-[var(--ink)]', compact && 'text-base')}>cyclewise<span className="text-[var(--primary)]">.</span></span>
  </NavLink>
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return <nav aria-label="Main navigation" className="space-y-1">
    {navigation.map(({ label, to, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={onNavigate} className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active')}>
      <Icon size={18} strokeWidth={1.8} />{label}
      {label === 'Overview' && <span className="ml-auto size-1.5 rounded-full bg-[var(--rose)]" />}
    </NavLink>)}
    <NavLink to="/check-in" onClick={onNavigate} className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active')}><Camera size={18} strokeWidth={1.8} />SmartSpectra check-in</NavLink>
  </nav>
}

export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
    <div>{eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--primary)]">{eyebrow}</p>}<h1 className="font-heading text-[2rem] font-semibold tracking-[-0.04em] text-[var(--ink)] sm:text-[2.4rem]">{title}</h1>{description && <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">{description}</p>}</div>
    {action}
  </div>
}
