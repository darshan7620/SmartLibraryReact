import * as reservationService from '../services/reservationService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Reservation adapter. Local service/repository/storage layer; export surface preserved.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** POST /reservations - create a reservation for the current member. Body: { bookId }. */
export async function createReservation(payload) {
  return run('/api/v1/reservations', () => reservationService.createReservation(payload))
}

/** GET /reservations/mine - the authenticated member's own reservations. */
export async function listMyReservations(params) {
  return run('/api/v1/reservations/mine', () => reservationService.listMyReservations(params))
}

/** GET /reservations (librarian) with optional `status`. */
export async function listReservations(params) {
  return run('/api/v1/reservations', () => reservationService.listReservations(params))
}

export async function getReservation(id) {
  return run(`/api/v1/reservations/${id}`, () => reservationService.getReservation(id))
}

/** POST /reservations/{id}/cancel - owner or librarian. */
export async function cancelReservation(id) {
  return run(`/api/v1/reservations/${id}/cancel`, () => reservationService.cancelReservation(id))
}

/** POST /reservations/{id}/ready (librarian). */
export async function markReservationReady(id) {
  return run(`/api/v1/reservations/${id}/ready`, () => reservationService.markReservationReady(id))
}

/** POST /reservations/{id}/fulfill (librarian). */
export async function fulfillReservation(id) {
  return run(`/api/v1/reservations/${id}/fulfill`, () => reservationService.fulfillReservation(id))
}
