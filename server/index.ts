import 'dotenv/config'
import express from 'express'
import { isRecordKind, createRecord, seedDemoRecords } from './recordsService'
import { recordsRepository } from './recordsRepository'
import { smartSpectraService } from './smartspectraService'
import { inferenceService } from './inferenceService'

export { recordsRepository }

export const app = express()
app.use(express.json({ limit: '32kb' }))

app.get('/api/records', (request, response) => {
  const records = recordsRepository.list()
  response.json(request.query.includeDemo === 'true' ? records : records.filter((record) => !record.isDemo))
})
app.post('/api/records', (request, response) => {
  const body: unknown = request.body
  if (!body || typeof body !== 'object' || !('kind' in body) || !('data' in body) || !isRecordKind(body.kind)) {
    response.status(400).json({ error: 'Invalid record kind or payload.' })
    return
  }
  const result = createRecord(body.kind, body.data)
  if ('error' in result) {
    response.status(400).json({ error: result.error })
    return
  }
  response.status(201).json(result.record)
})
app.delete('/api/records/:id', (request, response) => {
  response.status(recordsRepository.delete(request.params.id) ? 204 : 404).end()
})
app.delete('/api/records', (_request, response) => { recordsRepository.clear(); response.status(204).end() })
app.post('/api/demo', (_request, response) => response.status(201).json(seedDemoRecords()))
app.delete('/api/demo', (_request, response) => { recordsRepository.clearDemo(); response.status(204).end() })
app.get('/api/smartspectra/status', (_request, response) => response.json(smartSpectraService.status()))
app.get('/api/smartspectra/sessions/:id/preview', (request, response) => {
  response.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  const preview = smartSpectraService.preview(request.params.id)
  if (!preview) {
    response.status(204).end()
    return
  }
  response.set({
    'Content-Type': 'image/bmp',
  }).send(preview)
})
app.post('/api/smartspectra/sessions', async (request, response) => {
  try {
    response.status(201).json(await smartSpectraService.start(request.body?.consented === true, request.body?.consentVersion, {
      includeEda: request.body?.includeEda === true,
      includeExpressions: request.body?.includeExpressions === true,
      includePressureTrace: request.body?.includePressureTrace === true,
    }))
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 503
    response.status(status).json({ error: error instanceof Error ? error.message : 'SmartSpectra could not start.' })
  }
})
app.get('/api/smartspectra/sessions/:id', (request, response) => {
  const session = smartSpectraService.get(request.params.id)
  response.status(session ? 200 : 404).json(session ?? { error: 'SmartSpectra session was not found or has expired.' })
})
app.post('/api/smartspectra/sessions/:id/stop', async (request, response) => {
  try {
    const saveAs = request.body?.saveAs
    const persist = request.body?.persist
    if (saveAs !== undefined && saveAs !== 'measurements' && saveAs !== 'breathingSession') {
      response.status(400).json({ error: 'Choose a supported SmartSpectra save mode.' })
      return
    }
    if (persist !== undefined && typeof persist !== 'boolean') {
      response.status(400).json({ error: 'Choose a valid SmartSpectra persistence mode.' })
      return
    }
    response.json(await smartSpectraService.stop(request.params.id, saveAs === 'breathingSession' ? 'breathingSession' : true, persist !== false))
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 503
    response.status(status).json({ error: error instanceof Error ? error.message : 'Could not stop SmartSpectra.' })
  }
})
app.delete('/api/smartspectra/sessions/:id', async (request, response) => {
  try {
    await smartSpectraService.stop(request.params.id, false)
    response.status(204).end()
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 503
    response.status(status).json({ error: error instanceof Error ? error.message : 'Could not cancel SmartSpectra.' })
  }
})
app.get('/api/health', (_request, response) => response.json({ ok: true }))
app.get('/api/inference/status', (_request, response) => response.json(inferenceService.status()))
app.post('/api/inference/explain', async (request, response) => {
  try {
    response.json(await inferenceService.explain(request.body))
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 502
    response.status(status).json({ error: error instanceof Error ? error.message : 'Inference is unavailable.' })
  }
})
app.post('/api/inference/suggest', async (request, response) => {
  try {
    response.json(await inferenceService.suggest(request.body))
  } catch (error) {
    const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : 502
    response.status(status).json({ error: error instanceof Error ? error.message : 'Inference is unavailable.' })
  }
})

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.API_PORT ?? 4174)
  void recordsRepository.ready.then(() => app.listen(port, '127.0.0.1', () => console.info(`Baseline local API listening on 127.0.0.1:${port}`)))
}
process.on('SIGINT', () => { void smartSpectraService.shutdown().finally(() => { recordsRepository.close(); process.exit(0) }) })
process.on('SIGTERM', () => { void smartSpectraService.shutdown().finally(() => { recordsRepository.close(); process.exit(0) }) })
