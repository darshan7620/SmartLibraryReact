import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within, fireEvent, waitFor } from '@testing-library/react'
import LibrarianFinesPage from './LibrarianFinesPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as finesApi from '../../api/fines.js'

vi.mock('../../api/fines.js', () => ({
  listFines: vi.fn(),
  payFine: vi.fn(),
  waiveFine: vi.fn(),
}))

const emptyPage = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0,
  first: true,
  last: true,
}

const unpaidFine = {
  id: 5,
  loanId: 9,
  userFullName: 'Mia Member',
  amount: 2.5,
  status: 'UNPAID',
  assessedAt: '2026-02-01T10:15:00',
  paidAt: null,
}

function seed(content) {
  finesApi.listFines.mockResolvedValue({
    ...emptyPage,
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  })
}

describe('LibrarianFinesPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('records a payment after confirmation and reloads the list', async () => {
    seed([unpaidFine])
    finesApi.payFine.mockResolvedValue({ ...unpaidFine, status: 'PAID' })

    renderWithProviders(<LibrarianFinesPage />, { route: '/librarian/fines' })

    fireEvent.click(await screen.findByRole('button', { name: 'Mark paid' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark paid' }))

    await waitFor(() => expect(finesApi.payFine).toHaveBeenCalledWith(5))
    expect(await screen.findByText('Fine marked as paid.')).toBeInTheDocument()
    expect(finesApi.listFines).toHaveBeenCalledTimes(2)
  })

  it('waives a fine after confirmation', async () => {
    seed([unpaidFine])
    finesApi.waiveFine.mockResolvedValue({ ...unpaidFine, status: 'WAIVED' })

    renderWithProviders(<LibrarianFinesPage />, { route: '/librarian/fines' })

    fireEvent.click(await screen.findByRole('button', { name: 'Waive' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Waive' }))

    await waitFor(() => expect(finesApi.waiveFine).toHaveBeenCalledWith(5))
    expect(await screen.findByText('Fine waived.')).toBeInTheDocument()
  })

  it('surfaces an error when the action fails', async () => {
    seed([unpaidFine])
    finesApi.payFine.mockRejectedValue({
      response: { status: 409, data: { message: 'Fine has already been settled' } },
    })

    renderWithProviders(<LibrarianFinesPage />, { route: '/librarian/fines' })

    fireEvent.click(await screen.findByRole('button', { name: 'Mark paid' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark paid' }))

    expect(await screen.findByText('Fine has already been settled')).toBeInTheDocument()
  })

  it('only offers actions for unpaid fines', async () => {
    seed([{ ...unpaidFine, id: 6, status: 'PAID', paidAt: '2026-02-02T09:00:00' }])

    renderWithProviders(<LibrarianFinesPage />, { route: '/librarian/fines' })

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Paid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Waive' })).not.toBeInTheDocument()
  })
})
