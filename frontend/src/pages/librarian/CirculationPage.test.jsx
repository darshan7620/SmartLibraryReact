import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import CirculationPage from './CirculationPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as loansApi from '../../api/loans.js'
import * as usersApi from '../../api/users.js'
import * as copiesApi from '../../api/bookCopies.js'

vi.mock('../../api/loans.js', () => ({ listLoans: vi.fn(), issueLoan: vi.fn(), returnLoan: vi.fn() }))
vi.mock('../../api/users.js', () => ({ listUsers: vi.fn() }))
vi.mock('../../api/bookCopies.js', () => ({ listBookCopies: vi.fn() }))

const emptyPage = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true }

function seed() {
  usersApi.listUsers.mockResolvedValue({
    ...emptyPage,
    content: [{ id: 2, fullName: 'Mia Member', email: 'mia@example.com', role: 'MEMBER', active: true }],
  })
  copiesApi.listBookCopies.mockResolvedValue({
    ...emptyPage,
    content: [{ id: 10, copyCode: 'C-001', bookId: 1, bookTitle: 'Dune', status: 'AVAILABLE' }],
  })
  loansApi.listLoans.mockResolvedValue(emptyPage)
}

describe('CirculationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    seed()
  })

  it('issues a copy for the selected member and copy', async () => {
    loansApi.issueLoan.mockResolvedValue({
      id: 99,
      bookTitle: 'Dune',
      copyCode: 'C-001',
      userFullName: 'Mia Member',
      dueDate: '2026-02-01',
    })

    renderWithProviders(<CirculationPage />, { route: '/librarian/circulation' })

    await screen.findByRole('option', { name: 'Mia Member (mia@example.com)' })
    fireEvent.change(screen.getByLabelText('Member'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Available copy'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Issue' }))

    await waitFor(() =>
      expect(loansApi.issueLoan).toHaveBeenCalledWith({
        userId: 2,
        bookCopyId: 10,
        dueDate: undefined,
      }),
    )
    expect(await screen.findByText(/Issued "Dune" to Mia Member/)).toBeInTheDocument()
  })

  it('shows an error when issuing fails', async () => {
    loansApi.issueLoan.mockRejectedValue({
      response: { status: 409, data: { message: 'Copy not available' } },
    })

    renderWithProviders(<CirculationPage />, { route: '/librarian/circulation' })

    await screen.findByRole('option', { name: 'Mia Member (mia@example.com)' })
    fireEvent.change(screen.getByLabelText('Member'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Available copy'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Issue' }))

    expect(await screen.findByText('Copy not available')).toBeInTheDocument()
  })

  it('validates that a member and copy are selected', async () => {
    renderWithProviders(<CirculationPage />, { route: '/librarian/circulation' })
    await screen.findByRole('option', { name: 'Mia Member (mia@example.com)' })
    fireEvent.click(screen.getByRole('button', { name: 'Issue' }))

    expect(
      await screen.findByText('Select both a member and an available copy.'),
    ).toBeInTheDocument()
    expect(loansApi.issueLoan).not.toHaveBeenCalled()
  })
})
