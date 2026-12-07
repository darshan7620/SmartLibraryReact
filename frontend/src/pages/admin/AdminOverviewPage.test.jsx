import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen } from '@testing-library/react'
import AdminOverviewPage from './AdminOverviewPage.jsx'
import { renderWithProviders, adminSession } from '../../test/testUtils.jsx'
import * as dashboardApi from '../../api/dashboard.js'

vi.mock('../../api/dashboard.js', () => ({ getDashboardStats: vi.fn() }))

const stats = {
  totalBooks: 120,
  totalBookCopies: 340,
  availableCopies: 210,
  borrowedCopies: 130,
  activeLoans: 125,
  overdueLoans: 7,
  outstandingFines: 42.5,
  pendingRequests: 4,
  totalStudents: 60,
  totalLibrarians: 5,
}

describe('AdminOverviewPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('greets the administrator and renders database-backed totals', async () => {
    dashboardApi.getDashboardStats.mockResolvedValue(stats)

    renderWithProviders(<AdminOverviewPage />, { route: '/admin/dashboard', session: adminSession })
    expect(await screen.findByText('Hello, Ada Admin')).toBeInTheDocument()
    expect(await screen.findByText('Pending requests')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
    expect(screen.getByText('120')).toBeInTheDocument()
    expect(screen.getByText('60')).toBeInTheDocument()
    expect(screen.getByText((content) => content.includes('42.50'))).toBeInTheDocument()
  })

  it('links each statistic to the matching management screen', async () => {
    dashboardApi.getDashboardStats.mockResolvedValue(stats)

    renderWithProviders(<AdminOverviewPage />, { route: '/admin/dashboard', session: adminSession })
    expect(await screen.findByRole('link', { name: /Pending requests/ })).toHaveAttribute(
      'href',
      '/admin/requests',
    )
    expect(screen.getByRole('link', { name: /Overdue/ })).toHaveAttribute('href', '/admin/overdue')
  })

  it('surfaces an error when the statistics request fails', async () => {
    dashboardApi.getDashboardStats.mockRejectedValue({
      response: { status: 500, data: { message: 'Dashboard unavailable' } },
    })

    renderWithProviders(<AdminOverviewPage />, { route: '/admin/dashboard', session: adminSession })
    expect(await screen.findByText('Dashboard unavailable')).toBeInTheDocument()
  })
})
