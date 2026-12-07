import { mutate } from '../storage/db.js'
import { finesRepository } from '../repositories/fines.js'
import { loansRepository } from '../repositories/loans.js'
import { usersRepository } from '../repositories/users.js'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../lib/errors.js'
import { FINE_STATUSES } from '../lib/enums.js'
import { paginate } from '../lib/pagination.js'
import { roundMoney } from '../lib/money.js'
import { nowTimestamp } from '../repositories/helpers.js'
import { requireDatabase, requireSession, requireStaff } from './support.js'

/**
 * Local fine service.
 *
 * Mirrors the old `FineService`: fines are created only by the return workflow,
 * amounts are never changed by this service, and only UNPAID fines can transition
 * to PAID or WAIVED. Members may read only their own fines; a non-owner receives
 * 404 so the endpoint does not reveal another member's fine.
 */

export const FINE_DAILY_RATE = 0.5

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const status = String(value).trim()
  if (!FINE_STATUSES.includes(status)) {
    throw new ValidationError("Invalid value for parameter 'status'", { field: 'status' })
  }
  return status
}

export function toFineResponse(fine, db) {
  const loan = loansRepository.findById(db, fine.loanId)
  const user = loan ? usersRepository.findById(db, loan.userId) : null

  return {
    id: fine.id,
    loanId: loan?.id ?? fine.loanId ?? null,
    userId: user?.id ?? loan?.userId ?? null,
    userFullName: user?.fullName ?? null,
    amount: roundMoney(Number(fine.amount)),
    status: fine.status,
    assessedAt: fine.assessedAt,
    paidAt: fine.paidAt ?? null,
    version: fine.version,
  }
}

function requireFine(db, id) {
  const fine = finesRepository.findById(db, id)
  if (!fine) {
    throw new NotFoundError(`Fine not found with id ${id}`)
  }
  return fine
}

function requireVisible(fine, db, session) {
  const loan = loansRepository.findById(db, fine.loanId)
  const ownerId = loan?.userId ?? null
  if (session.user.role === 'MEMBER' && ownerId !== session.user.id) {
    throw new NotFoundError(`Fine not found with id ${fine.id}`)
  }
}

/** GET /fines/mine - the authenticated member's own fines. */
export async function listMyFines(params = {}) {
  const session = requireSession()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)

  const ownLoanIds = new Set(
    db.loans.filter((loan) => loan.userId === session.user.id).map((loan) => loan.id),
  )
  const matches = db.fines.filter(
    (fine) => ownLoanIds.has(fine.loanId) && (status === null || fine.status === status),
  )

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((fine) => toFineResponse(fine, db)),
  }
}

/** GET /fines - staff-only listing with optional status filter. */
export async function listFines(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)

  const matches = status === null ? db.fines : db.fines.filter((fine) => fine.status === status)
  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((fine) => toFineResponse(fine, db)),
  }
}

/** GET /fines/{id} - members only see their own; staff see any. */
export async function getFine(id) {
  const session = requireSession()
  const db = requireDatabase()
  const fine = requireFine(db, id)
  requireVisible(fine, db, session)
  return toFineResponse(fine, db)
}

/** POST /fines/{id}/pay - staff-only, UNPAID -> PAID. */
export async function payFine(id) {
  requireStaff()
  return mutate((draft) => {
    const fine = requireFine(draft, id)
    if (fine.status !== 'UNPAID') {
      throw new ConflictError(`Fine ${id} cannot be paid from status ${fine.status}`)
    }
    const updated = finesRepository.update(draft, fine.id, {
      status: 'PAID',
      paidAt: nowTimestamp(),
    })
    return toFineResponse(updated, draft)
  })
}

/** POST /fines/{id}/waive - staff-only, UNPAID -> WAIVED. */
export async function waiveFine(id) {
  requireStaff()
  return mutate((draft) => {
    const fine = requireFine(draft, id)
    if (fine.status !== 'UNPAID') {
      throw new ConflictError(`Fine ${id} cannot be waived from status ${fine.status}`)
    }
    const updated = finesRepository.update(draft, fine.id, {
      status: 'WAIVED',
    })
    return toFineResponse(updated, draft)
  })
}
