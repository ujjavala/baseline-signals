// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { CheckInPage } from './CheckInPage'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const pulse = {
  id: 'reading-1', kind: 'measurement', createdAt: '2026-12-25T10:00:00.000Z', isDemo: false,
  data: { measuredAt: '2026-12-25T10:00:00.000Z', metric: 'pulse', value: 68.44, unit: 'bpm', source: 'presage-smartspectra', explanation: 'test', limitations: 'test', stable: true },
}

function stubApi(session: { status: number; body: unknown }) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response
    if (url.endsWith('/status')) return reply(200, { configured: true, supportedPlatform: true, sdkVersion: '3.5.0' })
    if (url.endsWith('/stop')) {
      const requestBody = JSON.parse(String(init?.body ?? '{}')) as { saveAs?: string }
      return requestBody.saveAs === 'breathingSession'
        ? reply(200, { saved: 1, records: [], sessionRecord: { id: 'breathing-session-1', kind: 'breathingSession', createdAt: '2026-12-25T10:01:00.000Z', isDemo: false, data: { startedAt: '2026-12-25T10:00:00.000Z', finishedAt: '2026-12-25T10:01:00.000Z', consentedAt: '2026-12-25T10:00:00.000Z', consentVersion: '2026-12-25-v2', readings: [{ measuredAt: '2026-12-25T10:00:50.000Z', metric: 'breathing', value: 14, unit: 'breaths/min', stable: false }] } } })
        : reply(200, { saved: 1, records: [pulse] })
    }
    if (method === 'POST') return reply(201, { id: 'session-1', status: 'running' })
    if (method === 'DELETE') return reply(204, null)
    if (url.includes('/sessions/')) return reply(session.status, session.body)
    return reply(200, [pulse])
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function startCheckIn() {
  const view = render(<MemoryRouter><CheckInPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Review consent' }))
  screen.getAllByRole('checkbox').slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox))
  const start = screen.getByRole('button', { name: 'Start real check-in' })
  await waitFor(() => expect(start).toHaveProperty('disabled', false))
  fireEvent.click(start)
  return view
}

it('offers to save after the time limit and then shows the saved readings', async () => {
  stubApi({ status: 200, body: { id: 'session-1', status: 'timed-out', validationHint: null, error: null, measurements: [] } })
  await startCheckIn()
  fireEvent.click(await screen.findByRole('button', { name: 'Save stable readings' }))

  expect(await screen.findByRole('heading', { name: 'Your SmartSpectra readings' })).toBeTruthy()
  expect(screen.getByText('68.4')).toBeTruthy()
  expect(screen.getByText(/needs 5 earlier readings; you have 0/)).toBeTruthy()
  expect(screen.getByRole('link', { name: "Log today's context" })).toBeTruthy()
})

it('saves and shows the latest paced-breathing session snapshot', async () => {
  const fetchMock = stubApi({ status: 200, body: { id: 'session-1', status: 'running', validationHint: null, error: null, measurements: [{ metric: 'breathing', value: 14, unit: 'breaths/min', stable: false }] } })
  render(<MemoryRouter><CheckInPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Review consent' }))
  const checkboxes = screen.getAllByRole('checkbox')
  fireEvent.click(checkboxes[0])
  fireEvent.click(checkboxes[1])
  fireEvent.click(checkboxes[5])
  const start = screen.getByRole('button', { name: 'Start breathing session' })
  await waitFor(() => expect(start).toHaveProperty('disabled', false))
  fireEvent.click(start)

  fireEvent.click(await screen.findByRole('button', { name: 'Finish and save to history' }))

  expect(await screen.findByRole('heading', { name: 'Breathing session saved' })).toBeTruthy()
  expect(screen.getByText('14.0')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/smartspectra/sessions/session-1/stop', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ saveAs: 'breathingSession' }),
  }))
  expect(screen.getByRole('link', { name: 'Open signal history' }).getAttribute('href')).toBe('/heart-health?view=history')
})

it('lets the user start over when the session no longer exists', async () => {
  stubApi({ status: 404, body: { error: 'missing' } })
  await startCheckIn()
  fireEvent.click(await screen.findByRole('button', { name: 'Start over' }))
  expect(screen.getByRole('button', { name: 'Review consent' })).toBeTruthy()
})

it('cancels the session when the user leaves the page', async () => {
  const fetchMock = stubApi({ status: 200, body: { id: 'session-1', status: 'running', validationHint: null, error: null, measurements: [] } })
  const view = await startCheckIn()
  await screen.findByRole('heading', { name: 'SmartSpectra is measuring' })
  view.unmount()
  expect(fetchMock).toHaveBeenCalledWith('/api/smartspectra/sessions/session-1', expect.objectContaining({ method: 'DELETE', keepalive: true }))
})
