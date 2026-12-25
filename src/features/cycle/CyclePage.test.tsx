// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CyclePage } from './CyclePage'
import { useRecords } from '../../stores/records'

const add = vi.fn(async () => undefined)
beforeEach(() => {
  add.mockClear()
  useRecords.setState({ records: [], loading: false, error: null, add: add as never })
})

describe('cycle logging UI', () => {
  it('submits a validated period start and end', async () => {
    render(<MemoryRouter><CyclePage /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText(/Period started/), { target: { value: '2026-03-01' } })
    fireEvent.change(screen.getByLabelText(/Period ended/), { target: { value: '2026-03-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save period dates' }))
    await waitFor(() => expect(add).toHaveBeenCalledWith('period', { startDate: '2026-03-01', endDate: '2026-03-05' }))
  })
})
