import * as bookRequestService from '../services/bookRequestService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Book-request adapter.
 *
 * The exported functions and response shapes are unchanged, but they now call
 * the local service/repository/storage layer instead of the backend. Errors are
 * converted to the Axios-shaped envelope the existing pages already understand.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** POST /book-requests — a member asks to borrow a book. Body: { bookId }. */
export async function createBookRequest(payload) {
  return run('/api/v1/book-requests', () => bookRequestService.createBookRequest(payload))
}

/** GET /book-requests/mine — the authenticated member's own requests. */
export async function listMyBookRequests(params) {
  return run('/api/v1/book-requests/mine', () =>
    bookRequestService.listMyBookRequests(params),
  )
}

/** GET /book-requests (librarian/admin) with optional `status`. */
export async function listBookRequests(params) {
  return run('/api/v1/book-requests', () => bookRequestService.listBookRequests(params))
}

export async function getBookRequest(id) {
  return run(`/api/v1/book-requests/${id}`, () =>
    bookRequestService.getBookRequest(id),
  )
}

/**
 * POST /book-requests/{id}/approve (librarian/admin). Body is optional:
 * { bookCopyId } issues a specific copy, otherwise any available copy is used.
 */
export async function approveBookRequest(id, payload) {
  return run(`/api/v1/book-requests/${id}/approve`, () =>
    bookRequestService.approveBookRequest(id, payload ?? {}),
  )
}

/** POST /book-requests/{id}/reject (librarian/admin). Body: { note? }. */
export async function rejectBookRequest(id, payload) {
  return run(`/api/v1/book-requests/${id}/reject`, () =>
    bookRequestService.rejectBookRequest(id, payload ?? {}),
  )
}
