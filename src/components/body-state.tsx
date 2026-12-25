import { bodyState, bodyStateLabels, feltBefore } from '../lib/signals'
import type { MeasurementRecord } from '../lib/readings'
import { useRecords } from '../stores/records'

export function BodyStateCard({ readings }: { readings: MeasurementRecord[] }) {
  const records = useRecords((state) => state.records)
  const state = bodyState(readings, records)
  if (!readings.length) return null
  const felt = feltBefore(readings, records)
  return <div role="status" className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">Personal signal pattern</p>
    <p className="mt-1 font-heading text-lg font-semibold">{state ? bodyStateLabels[state.kind] : 'Not enough personal history yet'}</p>
    {!state ? <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">Needs 10 earlier days of stable readings for at least two signals. This does not infer mood or mental health.</p> : <>
      <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{state.kind === 'mixed' || state.kind === 'unclear' ? 'There is no overall direction.' : state.kind === 'usual' ? `${state.compared} signals are within your recent range.` : `${state.aligned} of ${state.compared} signals agree; ${state.aligned === 3 ? 'more consistent' : 'tentative'} pattern.`} Not a calibrated probability or a psychological assessment.</p>
      {state.kind !== 'usual' && <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">Stress, exercise, caffeine, illness or cycle phase can shift these signals.</p>}
    </>}
    {felt && <p className="mt-2 text-xs leading-5">On {felt.days} earlier days like this, you logged energy {felt.energy.toFixed(1)}, mood {felt.mood.toFixed(1)}{felt.stress === undefined ? '' : `, stress ${felt.stress.toFixed(1)}`} (out of 5).</p>}
  </div>
}
