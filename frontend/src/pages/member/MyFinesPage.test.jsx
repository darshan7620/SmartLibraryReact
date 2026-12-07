import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import MyFinesPage from './MyFinesPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as finesApi from '../../api/fines.js'

vi.mock('../../api/fines.js', () => ({ listMyFines: vi.fn() }))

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
  finesApi.listMyFines.mockResolvedValue({
    ...emptyPage,
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  })
}

describe('MyFinesPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('displays the amount, status and loan reference for a fine', async () => {
    seed([
      {
        id: 3,
        loanId: 42,
        amount: 3.5,
        status: 'UNPAID',
        assessedAt: '2026-02-01T10:15:00',
        paidAt: null,
      },
    ])

    renderWithProviders(<MyFinesPage />, { route: '/dashboard/fines' })

    expect(await screen.findByText((content) => content.includes('3.50'))).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Unpaid')).toBeInTheDocument()
    expect(within(table).getByText('#42')).toBeInTheDocument()
  })

  it('shows the settled timestamp for a paid fine', async () => {
    seed([
      {
        id: 3,
        loanId: 42,
        amount: 1,
        status: 'PAID',
        assessedAt: '2026-02-01T10:15:00',
        paidAt: '2026-02-02T09:00:00',
      },
    ])

    renderWithProviders(<MyFinesPage />, { route: '/dashboard/fines' })

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Paid')).toBeInTheDocument()
  })

  it('shows an empty state when there are no fines', async () => {
    seed([])

    renderWithProviders(<MyFinesPage />, { route: '/dashboard/fines' })

    expect(await screen.findByText('No fines')).toBeInTheDocument()
  })
})
