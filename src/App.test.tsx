// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('renders every routed screen with an empty local account', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const body = url.endsWith('/smartspectra/status')
      ? { configured: false, supportedPlatform: false, sdkVersion: '3.5.0' }
      : []
    return { ok: true, status: 200, json: async () => body } as Response
  }))

  const screens = [
    ['/', 'Your signals across your cycle.'],
    ['/my-cycle', 'Your cycle, your way'],
    ['/wellbeing', 'Notice what matters to you'],
    ['/heart-health', 'Signals'],
    ['/insights', 'Signals'],
    ['/check-in', 'Your SmartSpectra check-in'],
    ['/reports', 'Your wellbeing records'],
    ['/settings', 'Your data, your choice'],
  ] as const

  for (const [path, title] of screens) {
    window.history.pushState({}, '', path)
    render(<App />)
    expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeTruthy()
    if (path === '/insights') {
      expect(screen.getByRole('link', { name: 'Patterns' }).getAttribute('aria-current')).toBe('page')
    }
    cleanup()
  }
})
