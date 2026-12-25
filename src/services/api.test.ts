// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const sessionModeKey = 'baseline.storage-mode'

beforeEach(() => {
  window.localStorage.setItem(sessionModeKey, 'session')
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) } as Response)))
})

afterEach(() => {
  window.localStorage.removeItem(sessionModeKey)
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
})

describe('browser-session record storage', () => {
  it('creates, lists, removes, and clears records without calling the API', async () => {
    const record = await api.add('period', { startDate: '2026-12-01', endDate: '2026-12-05' })
    expect(record.isDemo).toBe(false)
    expect(await api.list()).toEqual([record])
    await api.remove(record.id)
    expect(await api.list()).toEqual([])

    await api.add('weight', { date: '2026-12-02', kilograms: 60 })
    await api.clear()
    expect(await api.list()).toEqual([])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps demo rows hidden unless explicitly requested', async () => {
    const result = await api.addDemo()
    expect(result.added).toBe(true)
    expect(result.count).toBeGreaterThan(0)
    expect(await api.list()).toEqual([])
    expect((await api.list(true)).every((record) => record.isDemo)).toBe(true)
    await api.clearDemo()
    expect(await api.list(true)).toEqual([])
  })

  it('does not allow generic browser-created SDK measurements', async () => {
    await expect(api.add('measurement', {
      measuredAt: '2026-12-01T10:00:00.000Z',
      metric: 'pulse',
      value: 72,
      unit: 'bpm',
      source: 'presage-smartspectra',
      explanation: 'A test value.',
      limitations: 'Not a measurement.',
    })).rejects.toThrow('SmartSpectra records can only be saved from an active local SDK session.')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('requests transient SDK records and stores them only in this tab', async () => {
    const sample = {
      id: 'temporary-reading',
      kind: 'measurement',
      data: {
        measuredAt: '2026-12-01T10:00:00.000Z',
        metric: 'pulse',
        value: 72,
        unit: 'bpm',
        source: 'presage-smartspectra',
        stable: true,
        explanation: 'A test value.',
        limitations: 'Not a diagnosis.',
      },
      createdAt: '2026-12-01T10:00:00.000Z',
      isDemo: false,
    }
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ saved: 1, records: [sample] }),
    } as Response)

    await api.stopSmartSpectra('temporary-session')
    expect(JSON.parse(String(window.sessionStorage.getItem('baseline.records.v1')))).toEqual([sample])
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ saveAs: 'measurements', persist: false })
    expect(await api.list()).toEqual([sample])
  })
})
