import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tempDirectory = mkdtempSync(join(tmpdir(), 'baseline-test-'))
process.env.BASELINE_DB_PATH = join(tempDirectory, 'test.sqlite')
process.env.NODE_ENV = 'test'
let app: import('express').Express
let closeDatabase: () => void

beforeAll(async () => {
  const server = await import('./index')
  await server.recordsRepository.ready
  app = server.app
  closeDatabase = server.recordsRepository.close
})
afterAll(() => { closeDatabase(); rmSync(tempDirectory, { recursive: true, force: true }) })

describe('local records API', () => {
  it('validates, persists, exports, and deletes user records', async () => {
    const invalid = await request(app).post('/api/records').send({ kind: 'symptom', data: { date: 'nope', name: 'Cramps', intensity: 9 } })
    expect(invalid.status).toBe(400)
    const fabricatedMeasurement = await request(app).post('/api/records').send({ kind: 'measurement', data: { measuredAt: '2026-03-01T10:00:00.000Z', metric: 'pulse', value: 72, unit: 'bpm', source: 'presage-smartspectra', explanation: 'test', limitations: 'test' } })
    expect(fabricatedMeasurement.status).toBe(400)
    const fabricatedSession = await request(app).post('/api/records').send({ kind: 'breathingSession', data: { startedAt: '2026-03-01T10:00:00.000Z', finishedAt: '2026-03-01T10:01:00.000Z', consentedAt: '2026-03-01T10:00:00.000Z', consentVersion: '2026-12-25-v2', readings: [] } })
    expect(fabricatedSession.status).toBe(400)

    const created = await request(app).post('/api/records').send({ kind: 'period', data: { startDate: '2026-03-01', endDate: '2026-03-05' } })
    expect(created.status).toBe(201)
    expect(created.body.isDemo).toBe(false)
    const list = await request(app).get('/api/records')
    expect(list.body).toHaveLength(1)
    expect(list.body[0].data.startDate).toBe('2026-03-01')

    expect((await request(app).delete(`/api/records/${created.body.id}`)).status).toBe(204)
    expect((await request(app).get('/api/records')).body).toHaveLength(0)
  })

  it('labels demo rows and removes them independently', async () => {
    const personal = await request(app).post('/api/records').send({ kind: 'weight', data: { date: '2026-03-01', kilograms: 60 } })
    expect((await request(app).post('/api/demo')).status).toBe(201)
    const defaultList = await request(app).get('/api/records')
    expect(defaultList.body.some((record: { isDemo: boolean }) => record.isDemo)).toBe(false)
    const all = await request(app).get('/api/records?includeDemo=true')
    expect(all.body.some((record: { isDemo: boolean }) => record.isDemo)).toBe(true)
    expect(all.body.some((record: { kind: string }) => record.kind === 'measurement')).toBe(false)
    expect((await request(app).delete('/api/demo')).status).toBe(204)
    const remaining = await request(app).get('/api/records?includeDemo=true')
    expect(remaining.body).toHaveLength(1)
    expect(remaining.body[0].id).toBe(personal.body.id)
    await request(app).delete('/api/records')
  })

  it('stores validated playbook feedback in the local records table', async () => {
    const invalid = await request(app).post('/api/records').send({ kind: 'playbookFeedback', data: { date: '2026-03-10', patternKey: 'stress', patternKind: 'activated', action: 'paced-breathing', helpfulness: 'helpful' } })
    expect(invalid.status).toBe(400)

    const created = await request(app).post('/api/records').send({ kind: 'playbookFeedback', data: { date: '2026-03-10', patternKey: 'v1|pulse:1|hrv:1', patternKind: 'activated', action: 'paced-breathing', helpfulness: 'helpful' } })
    expect(created.status).toBe(201)
    const listed = await request(app).get('/api/records')
    expect(listed.body.find((record: { id: string }) => record.id === created.body.id).kind).toBe('playbookFeedback')
    expect((await request(app).delete(`/api/records/${created.body.id}`)).status).toBe(204)
  })

  it('requires explicit current consent before attempting a live SDK session', async () => {
    const response = await request(app).post('/api/smartspectra/sessions').send({ consented: false })
    expect(response.status).toBe(400)
    expect(response.body.error).toContain('consent')
  })

  it('reports server-side SDK configuration without exposing credentials', async () => {
    const response = await request(app).get('/api/smartspectra/status')
    expect(response.status).toBe(200)
    expect(response.body.sdkVersion).toBe('3.5.0')
    expect(response.body).not.toHaveProperty('apiKey')
  })

  it('returns an empty no-store response when a session has no preview frame yet', async () => {
    const response = await request(app).get('/api/smartspectra/sessions/no-session/preview')
    expect(response.status).toBe(204)
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('rejects unknown SmartSpectra save modes', async () => {
    const response = await request(app).post('/api/smartspectra/sessions/no-session/stop').send({ saveAs: 'arbitrary' })
    expect(response.status).toBe(400)
  })
})
