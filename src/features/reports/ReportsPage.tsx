import { FileDown, FileText } from 'lucide-react'
import { PageHeader } from '../../components/layout'
import { EmptyState, SectionCard } from '../../components/content'
import { Button, Card } from '../../components/ui'
import { exportCsv, exportJson } from '../../lib/export'
import { useRecords } from '../../stores/records'

export function ReportsPage() {
  const records = useRecords((state) => state.records)
  const counts = ['period', 'symptom', 'daily', 'activity', 'weight', 'measurement', 'breathingSession', 'playbookFeedback'].map((kind) => ({ kind, count: records.filter((record) => record.kind === kind).length }))
  return <>
    <PageHeader eyebrow="REPORTS" title="Your wellbeing records" description="Download a portable copy of the entries stored in your local Baseline database." />
    <SectionCard title="Export your data" description="JSON preserves all fields; CSV is convenient for spreadsheets.">
      {records.length ? <><div className="mb-5 grid gap-3 sm:grid-cols-3">{counts.filter((item) => item.count).map((item) => <Card key={item.kind} className="p-4"><p className="text-xs capitalize text-[var(--muted)]">{item.kind === 'daily' ? 'Daily wellbeing' : item.kind === 'playbookFeedback' ? 'Playbook feedback' : item.kind === 'breathingSession' ? 'Paced-breathing sessions' : `${item.kind} records`}</p><p className="mt-1 font-heading text-xl font-semibold">{item.count}</p></Card>)}</div><div className="flex flex-wrap gap-3"><Button onClick={() => exportJson(records)}><FileDown size={16} />Download JSON</Button><Button variant="outline" onClick={() => exportCsv(records)}><FileText size={16} />Download CSV</Button></div></> : <EmptyState icon={<FileText size={21} />} title="No records to export" description="After you add entries, your data export will be available here." />}
    </SectionCard>
    <p className="mt-4 text-xs leading-5 text-[var(--muted)]">Exports are generated in your browser and are not uploaded. Demo entries are identified in the export. Delete stored records from Settings when you no longer need them.</p>
  </>
}
