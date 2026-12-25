import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { Toaster } from 'sonner'
import { AppLayout } from './components/layout'
import { Button } from './components/ui'
import { useRecords } from './stores/records'

const OverviewPage = lazy(() => import('./features/overview/OverviewPage').then((module) => ({ default: module.OverviewPage })))

const CyclePage = lazy(() => import('./features/cycle/CyclePage').then((module) => ({ default: module.CyclePage })))
const WellbeingPage = lazy(() => import('./features/wellbeing/WellbeingPage').then((module) => ({ default: module.WellbeingPage })))
const HeartPage = lazy(() => import('./features/heart/HeartPage').then((module) => ({ default: module.HeartPage })))
const InsightsPage = lazy(() => import('./features/insights/InsightsPage').then((module) => ({ default: module.InsightsPage })))
const CheckInPage = lazy(() => import('./features/check-in/CheckInPage').then((module) => ({ default: module.CheckInPage })))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const ReportsPage = lazy(() => import('./features/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })))

function AppRoutes() {
  const refresh = useRecords((state) => state.refresh)
  const error = useRecords((state) => state.error)
  const loading = useRecords((state) => state.loading)
  useEffect(() => { void refresh() }, [refresh])
  return <><Toaster position="top-right" richColors />{error && <div role="alert" className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-[#EBCFD7] bg-white p-4 text-xs shadow-xl"><span className="text-[#A34F6C]">Local database unavailable: {error}</span><Button variant="outline" size="sm" disabled={loading} onClick={() => void refresh()}>{loading && <LoaderCircle size={14} className="animate-spin" />}Retry</Button></div>}<Suspense fallback={<div role="status" className="p-8 text-sm text-[var(--muted)]">Loading your space…</div>}><Routes><Route element={<AppLayout />}><Route index element={<OverviewPage />} /><Route path="my-cycle" element={<CyclePage />} /><Route path="wellbeing" element={<WellbeingPage />} /><Route path="heart-health" element={<HeartPage />} /><Route path="insights" element={<InsightsPage />} /><Route path="check-in" element={<CheckInPage />} /><Route path="settings" element={<SettingsPage />} /><Route path="reports" element={<ReportsPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Route></Routes></Suspense></>
}
export default function App() { return <BrowserRouter><AppRoutes /></BrowserRouter> }
