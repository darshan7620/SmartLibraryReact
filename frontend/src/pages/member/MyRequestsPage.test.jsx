import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within, fireEvent } from '@testing-library/react'
import MyRequestsPage from './MyRequestsPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as bookRequestsApi from '../../api/bookRequests.js'

vi.mock('../../api/bookRequests.js', () => ({ listMyBookRequests: vi.fn() }))

const emptyPage = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0,
  first: true,
  last: true,
}

function seed(content) {
  bookRequestsApi.listMyBookRequests.mockResolvedValue({
    ...emptyPage,
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  })
}

describe('MyRequestsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists requests with their status and outcome', async () => {
    seed([
      {
        id: 1,
        bookId: 5,
        bookTitle: 'Dune',
        status: 'PENDING',
        requestedAt: '2026-02-01T10:15:00',
        decidedAt: null,
        decisionNote: null,
        loanId: null,
      },
      {
        id: 2,
        bookId: 9,
        bookTitle: 'Neuromancer',
        status: 'APPROVED',
        requestedAt: '2026-01-20T08:00:00',
        decidedAt: '2026-01-21T09:00:00',
        decisionNote: null,
        loanId: 77,
        loanDueDate: '2026-02-10',
      },
    ])

    renderWithProviders(<MyRequestsPage />, { route: '/dashboard/requests' })

    const table = await screen.findByRole('table')
    expect(within(table).getByRole('link', { name: 'Dune' })).toBeInTheDocument()
    expect(within(table).getByText('Pending')).toBeInTheDocument()
    expect(within(table).getByText('Approved')).toBeInTheDocument()
    expect(within(table).getByText(/Loan due/)).toBeInTheDocument()
  })

  it('shows the decision note for a rejected request', async () => {
    seed([
      {
        id: 3,
        bookId: 9,
        bookTitle: 'Neuromancer',
        status: 'REJECTED',
        requestedAt: '2026-01-20T08:00:00',
        decidedAt: '2026-01-21T09:00:00',
        decisionNote: 'Only one copy per member',
        loanId: null,
      },
    ])

    renderWithProviders(<MyRequestsPage />, { route: '/dashboard/requests' })

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Only one copy per member')).toBeInTheDocument()
  })

  it('refetches when the status filter changes', async () => {
    seed([])

    renderWithProviders(<MyRequestsPage />, { route: '/dashboard/requests' })

    await screen.findByText('No requests')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'PENDING' } })

    await screen.findByLabelText('Status')
    expect(bookRequestsApi.listMyBookRequests).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'PENDING', page: 0 }),
    )
  })
})
