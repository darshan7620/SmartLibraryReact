import * as fineService from '../services/fineService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Fine adapter. Local service/repository/storage layer; export surface preserved.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** GET /fines/mine - the authenticated member's own fines. */
export async function listMyFines(params) {
  return run('/api/v1/fines/mine', () => fineService.listMyFines(params))
}

/** GET /fines (librarian) with optional `status`. */
export async function listFines(params) {
  return run('/api/v1/fines', () => fineService.listFines(params))
}

export async function getFine(id) {
  return run(`/api/v1/fines/${id}`, () => fineService.getFine(id))
}

/** POST /fines/{id}/pay (librarian) - records a status change; no real payment. */
export async function payFine(id) {
  return run(`/api/v1/fines/${id}/pay`, () => fineService.payFine(id))
}

/** POST /fines/{id}/waive (librarian). */
export async function waiveFine(id) {
  return run(`/api/v1/fines/${id}/waive`, () => fineService.waiveFine(id))
}
