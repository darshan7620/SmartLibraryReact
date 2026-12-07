import * as loanService from '../services/loanService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Loan adapter.
 *
 * Issue, return, and all loan reads now run against the local service/repository/
 * storage layer. The export surface stays the same so pages remain unchanged.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** POST /loans (librarian) - issue a copy. Body: { userId, bookCopyId, dueDate? }. */
export async function issueLoan(payload) {
  return run('/api/v1/loans', () => loanService.issueLoan(payload))
}

/** POST /loans/{id}/return (librarian) -> { loan, fine }. */
export async function returnLoan(id) {
  return run(`/api/v1/loans/${id}/return`, () => loanService.returnLoan(id))
}

/** GET /loans/mine - the authenticated member's own loans. */
export async function listMyLoans(params) {
  return run('/api/v1/loans/mine', () => loanService.listMyLoans(params))
}

/** GET /loans/overdue (librarian). */
export async function listOverdueLoans(params) {
  return run('/api/v1/loans/overdue', () => loanService.listOverdueLoans(params))
}

/** GET /loans (librarian) with optional `status` and `userId`. */
export async function listLoans(params) {
  return run('/api/v1/loans', () => loanService.listLoans(params))
}

export async function getLoan(id) {
  return run(`/api/v1/loans/${id}`, () => loanService.getLoan(id))
}
