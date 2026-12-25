import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tempDirectory = mkdtempSync(join(tmpdir(), 'cyclewise-test-'))
process.env.CYCLEWISE_DB_PATH = join(tempDirectory, 'test.sqlite')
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
})
