import { useState } from 'react'
import { Download, LockKeyhole, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/layout'
import { SectionCard } from '../../components/content'
import { Button, Card } from '../../components/ui'
import { exportCsv, exportJson } from '../../lib/export'
import { useRecords } from '../../stores/records'

export function SettingsPage() {
  const records = useRecords((state) => state.records)
  const clear = useRecords((state) => state.clear)
  const seedDemo = useRecords((state) => state.seedDemo)
  const clearDemo = useRecords((state) => state.clearDemo)
  const includeDemo = useRecords((state) => state.includeDemo)
  const refresh = useRecords((state) => state.refresh)
  const [busy, setBusy] = useState(false)
  const demoRecords = records.filter((record) => record.isDemo)
  async function addDemo() {
    setBusy(true)
    try { await seedDemo(); toast.success('Fictional demo entries are ready') }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not load demo data') }
    finally { setBusy(false) }
  }
  async function removeDemo() {
    if (!window.confirm('Remove all fictional demo entries? Your own entries will remain.')) return
    try { await clearDemo(); toast.success('Demo entries removed') } catch { toast.error('Could not remove demo data') }
  }
  async function deleteAll() {
    if (!window.confirm('Permanently delete all CycleWise records from this local database? Export first if you need a copy.')) return
    setBusy(true)
    try { await clear(); toast.success('All records deleted') } catch { toast.error('Could not delete records') }
    finally { setBusy(false); void refresh() }
  }
  return <>
    <PageHeader eyebrow="SETTINGS & PRIVACY" title="Your data, your choice" description="CycleWise stores only the entries you choose to make. You can export or delete them at any time." />
    <div className="grid max-w-4xl gap-5">
      <SectionCard title="Your local data" description="This initial build uses a SQLite database on this machine, accessed through a loopback-only API. No account or cloud sync is configured.">
        <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => exportJson(records)} disabled={!records.length}><Download size={15} />Export JSON</Button><Button variant="outline" onClick={() => exportCsv(records)} disabled={!records.length}><Download size={15} />Export CSV</Button></div>
        <p className="mt-3 text-[11px] text-[var(--muted)]">Exports include cycle dates, symptoms, daily logs, activity and optional weight entries. Handle exported files carefully.</p>
      </SectionCard>
      <SectionCard title="Try the demo" description="Real personal records are the default. Demo mode is an optional showcase with fictional cycle, wellbeing, activity and weight records; it never includes fictional SmartSpectra measurements.">
        <div className="flex flex-wrap items-center gap-3"><Button onClick={addDemo} disabled={busy || includeDemo}>{includeDemo ? 'Demo mode is on' : 'Try the demo'}</Button>{includeDemo && <Button variant="outline" onClick={removeDemo}><Trash2 size={15} />Exit demo and remove its data</Button>}<span className="text-xs text-[var(--muted)]">{includeDemo ? `${demoRecords.length} fictional entries shown` : 'Fictional entries are hidden'}</span></div>
      </SectionCard>
      <SectionCard title="SmartSpectra core signals" description="SmartSpectra powers CycleWise's core signal and context experience. A live camera session starts only after consent.">
        <div className="flex items-start gap-3 rounded-xl bg-[var(--surface-soft)] p-4"><LockKeyhole size={17} className="mt-0.5 text-[var(--primary)]" /><p className="text-xs leading-5 text-[var(--muted)]">Live capture uses the local Node SDK camera on a supported host. Your Presage API key stays in the server environment. The SDK automatically sends derived measurements for AI Insights involving Anthropic; this cannot be disabled, even though telemetry summaries are off. See the check-in notice and privacy page before using real sessions. The current app is a local try-out, not a hosted multi-user service.</p></div>
      </SectionCard>
      <SectionCard title="Delete all records" description="This permanently removes personal and demo records from the local database.">
        <Button variant="outline" disabled={busy || !records.length} onClick={deleteAll} className="border-[#EBCFD7] text-[#A34F6C] hover:bg-[#FCF2F4]"><Trash2 size={15} />Delete all records</Button>
      </SectionCard>
      <Card className="flex items-start gap-3 p-4"><ShieldCheck size={18} className="mt-0.5 text-[var(--primary)]" /><p className="text-xs leading-5 text-[var(--muted)]">CycleWise is for general wellbeing information and is not a medical device. Review your <Link to="/reports" className="font-semibold text-[var(--primary)] underline">reports and exports</Link> before deleting data.</p></Card>
    </div>
  </>
}
