// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { CheckInPage } from './CheckInPage'

afterEach(() => vi.unstubAllGlobals())

it('requires explicit consent and starts a real server-owned SDK session without browser camera access', async () => {
  const camera = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: camera } })
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const body = method === 'POST' && url.endsWith('/sessions')
      ? { id: 'real-session', status: 'running' }
      : url.endsWith('/status')
        ? { configured: true, supportedPlatform: true, sdkVersion: '3.5.0' }
        : url.endsWith('/sessions/real-session')
          ? { id: 'real-session', status: 'running', validationHint: null, error: null, measurements: [] }
          : {}
    return { ok: true, status: 200, json: async () => body } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<MemoryRouter><CheckInPage /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Review consent' }))
  const [adultCheckbox, processingCheckbox] = screen.getAllByRole('checkbox')
  expect(adultCheckbox).toHaveProperty('checked', false)
  expect(processingCheckbox).toHaveProperty('checked', false)
  expect(screen.getByRole('button', { name: 'Start real check-in' })).toHaveProperty('disabled', true)
  fireEvent.click(adultCheckbox)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start real check-in' })).toHaveProperty('disabled', true))
  fireEvent.click(processingCheckbox)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start real check-in' })).toHaveProperty('disabled', false))
  fireEvent.click(screen.getByRole('button', { name: 'Start real check-in' }))
  expect(await screen.findByRole('heading', { name: 'SmartSpectra is measuring' })).toBeTruthy()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/smartspectra/sessions', expect.objectContaining({ method: 'POST' })))
  expect(camera).not.toHaveBeenCalled()
})
