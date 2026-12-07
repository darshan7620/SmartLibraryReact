import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, within, fireEvent, waitFor } from '@testing-library/react'
import MyReservationsPage from './MyReservationsPage.jsx'
import { renderWithProviders } from '../../test/testUtils.jsx'
import * as reservationsApi from '../../api/reservations.js'

vi.mock('../../api/reservations.js', () => ({
  listMyReservations: vi.fn(),
  cancelReservation: vi.fn(),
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

function seed(content) {
  reservationsApi.listMyReservations.mockResolvedValue({
    ...emptyPage,
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  })
}

const waitingReservation = {
  id: 7,
  bookTitle: 'Dune',
  reservationDate: '2026-02-01T10:15:00',
  status: 'WAITING',
  effectiveStatus: 'WAITING',
  queuePosition: 2,
  expiresAt: '2026-02-04T10:15:00',
}

describe('MyReservationsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists a reservation with its queue position and status', async () => {
    seed([waitingReservation])

    renderWithProviders(<MyReservationsPage />, { route: '/dashboard/reservations' })

    expect(await screen.findByText('Dune')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Waiting')).toBeInTheDocument()
    expect(within(table).getByText('2')).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('cancels a reservation after confirmation', async () => {
    seed([waitingReservation])
    reservationsApi.cancelReservation.mockResolvedValue({ id: 7, status: 'CANCELLED' })

    renderWithProviders(<MyReservationsPage />, { route: '/dashboard/reservations' })

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }))

    await waitFor(() => expect(reservationsApi.cancelReservation).toHaveBeenCalledWith(7))
    expect(await screen.findByText('Reservation cancelled.')).toBeInTheDocument()
  })

  it('keeps the dialog open and shows the error when the cancel fails', async () => {
    seed([waitingReservation])
    reservationsApi.cancelReservation.mockRejectedValue({
      response: { status: 409, data: { message: 'Reservation cannot be cancelled' } },
    })

    renderWithProviders(<MyReservationsPage />, { route: '/dashboard/reservations' })

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }))

    expect(await screen.findByText('Reservation cannot be cancelled')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows an empty state when there are no reservations', async () => {
    seed([])

    renderWithProviders(<MyReservationsPage />, { route: '/dashboard/reservations' })

    expect(await screen.findByText('No reservations')).toBeInTheDocument()
  })
})
