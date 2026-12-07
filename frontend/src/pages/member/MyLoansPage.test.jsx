import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import MyLoansPage from './MyLoansPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as loansApi from '../../api/loans.js'

vi.mock('../../api/loans.js', () => ({ listMyLoans: vi.fn() }))

describe('MyLoansPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists loans with overdue information', async () => {
    loansApi.listMyLoans.mockResolvedValue({
      content: [
        {
          id: 1,
          bookTitle: 'Dune',
          copyCode: 'C-001',
          issueDate: '2026-01-01',
          dueDate: '2026-01-15',
          returnDate: null,
          status: 'ACTIVE',
          overdue: true,
          daysOverdue: 3,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    })

    renderWithProviders(<MyLoansPage />, { route: '/dashboard/loans' })

    expect(await screen.findByText('Dune')).toBeInTheDocument()
    expect(screen.getByText('C-001')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
    expect(screen.getByText('3 day(s) overdue')).toBeInTheDocument()
  })

  it('shows an empty state when there are no loans', async () => {
    loansApi.listMyLoans.mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    })

    renderWithProviders(<MyLoansPage />, { route: '/dashboard/loans' })
    expect(await screen.findByText('No loans yet')).toBeInTheDocument()
  })
})
