// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HeartPage } from './heart/HeartPage'
import { WellbeingPage } from './wellbeing/WellbeingPage'
import { useRecords } from '../stores/records'
import type { StoredRecord } from '../types'

const createdAt = '2026-03-02T09:00:00.000Z'
const records: StoredRecord[] = [
  { id: 'daily-1', kind: 'daily', createdAt, isDemo: false, data: { date: '2026-03-01', energy: 3, mood: 4 } },
  { id: 'weight-1', kind: 'weight', createdAt, isDemo: false, data: { date: '2026-03-01', kilograms: 61.5 } },
  { id: 'pulse-1', kind: 'measurement', createdAt, isDemo: false, data: { measuredAt: createdAt, metric: 'pulse', value: 68, unit: 'bpm', source: 'presage-smartspectra', stable: true, explanation: 'Test reading', limitations: 'Test only' } },
  { id: 'breathing-session-1', kind: 'breathingSession', createdAt, isDemo: false, data: { startedAt: '2026-03-01T10:00:00.000Z', finishedAt: '2026-03-01T10:01:00.000Z', consentedAt: '2026-03-01T10:00:00.000Z', consentVersion: '2026-12-25-v2', readings: [{ measuredAt: '2026-03-01T10:00:50.000Z', metric: 'breathing', value: 14, unit: 'breaths/min', stable: true }] } },
]
const remove = vi.fn(async () => undefined)

beforeEach(() => {
  remove.mockClear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  useRecords.setState({ records, loading: false, error: null, remove })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('deleting individual entries', () => {
  it.each([
    ['daily check-in', WellbeingPage, /^Delete Check-in/, 'daily-1'],
    ['weight entry', WellbeingPage, 'Delete 61.5 kg', 'weight-1'],
    ['SmartSpectra reading', HeartPage, /^Delete Pulse rate reading/, 'pulse-1'],
    ['paced-breathing session', HeartPage, /^Delete paced-breathing session/, 'breathing-session-1'],
  ] as const)('deletes a %s only after confirmation', async (_label, Page, name, id) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<MemoryRouter><Page /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name }))
    expect(remove).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(remove).toHaveBeenCalledExactlyOnceWith(id))
  })
})
