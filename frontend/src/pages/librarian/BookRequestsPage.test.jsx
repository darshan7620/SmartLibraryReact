import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within, fireEvent, waitFor } from '@testing-library/react'
import BookRequestsPage from './BookRequestsPage.jsx'
import { renderWithProviders, librarianSession } from '../../test/testUtils.jsx'
import * as bookRequestsApi from '../../api/bookRequests.js'

vi.mock('../../api/bookRequests.js', () => ({
  listBookRequests: vi.fn(),
  approveBookRequest: vi.fn(),
  rejectBookRequest: vi.fn(),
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

const pendingRequest = {
  id: 1,
  userId: 2,
  userFullName: 'Mia Member',
  bookId: 5,
  bookTitle: 'Dune',
  bookIsbn: '9780441013593',
  status: 'PENDING',
  requestedAt: '2026-02-01T10:15:00',
  decidedAt: null,
  decidedByName: null,
  decisionNote: null,
  loanId: null,
  loanDueDate: null,
}

function seed(content) {
  bookRequestsApi.listBookRequests.mockResolvedValue({
    ...emptyPage,
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  })
}

describe('BookRequestsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists incoming requests for review', async () => {
    seed([pendingRequest])

    renderWithProviders(<BookRequestsPage />, { route: '/librarian/requests', session: librarianSession })

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Mia Member')).toBeInTheDocument()
    expect(within(table).getByText('Dune')).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Reject' })).toBeInTheDocument()
  })

  it('approves a request after confirmation and reloads the list', async () => {
    seed([pendingRequest])
    bookRequestsApi.approveBookRequest.mockResolvedValue({ ...pendingRequest, status: 'APPROVED' })

    renderWithProviders(<BookRequestsPage />, { route: '/librarian/requests', session: librarianSession })

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve & issue' }))

    await waitFor(() => expect(bookRequestsApi.approveBookRequest).toHaveBeenCalledWith(1))
    expect(await screen.findByText(/Approved "Dune"/)).toBeInTheDocument()
    expect(bookRequestsApi.listBookRequests).toHaveBeenCalledTimes(2)
  })

  it('rejects a request with an optional note', async () => {
    seed([pendingRequest])
    bookRequestsApi.rejectBookRequest.mockResolvedValue({ ...pendingRequest, status: 'REJECTED' })

    renderWithProviders(<BookRequestsPage />, { route: '/librarian/requests', session: librarianSession })

    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Not available this term' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject' }))

    await waitFor(() =>
      expect(bookRequestsApi.rejectBookRequest).toHaveBeenCalledWith(1, {
        note: 'Not available this term',
      }),
    )
    expect(await screen.findByText(/Rejected "Dune"/)).toBeInTheDocument()
  })

  it('shows an empty state when there are no requests', async () => {
    seed([])

    renderWithProviders(<BookRequestsPage />, { route: '/librarian/requests', session: librarianSession })

    expect(await screen.findByText('No requests')).toBeInTheDocument()
  })
})
