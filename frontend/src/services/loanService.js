import { mutate } from '../storage/db.js'
import { loansRepository } from '../repositories/loans.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { booksRepository } from '../repositories/books.js'
import { usersRepository } from '../repositories/users.js'
import { finesRepository } from '../repositories/fines.js'
import {
  ConflictError,
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ValidationError,
} from '../lib/errors.js'
import { LOAN_STATUSES } from '../lib/enums.js'
import { Validator } from '../lib/validation.js'
import { paginate } from '../lib/pagination.js'
import {
  addDays,
  daysBetweenDateOnly,
  isAfterDateOnly,
  isDateOnlyString,
  toDateOnly,
} from '../lib/clock.js'
import { roundMoney } from '../lib/money.js'
import { nowTimestamp } from '../repositories/helpers.js'
import { requireDatabase, requireSession, requireStaff } from './support.js'

/**
 * Local loan service.
 *
 * Mirrors the old `LoanService`: only staff issue/return copies, the borrower
 * must be an active user, the copy must be AVAILABLE and have no existing ACTIVE
 * loan, and the due date must be after the issue date. Issue updates the copy to
 * LOANED and creates the ACTIVE loan in the same `mutate()` so the two writes
 * can never diverge.
 *
 * Return marks the loan RETURNED, releases the copy to AVAILABLE, and assesses an
 * overdue fine when the return is late. The whole return is atomic.
 *
 * Overdue is derived at read time (`ACTIVE && referenceDate > dueDate`), exactly
 * like `LoanMapper`, so no stale persisted OVERDUE value is required.
 */

export const DEFAULT_LOAN_DURATION_DAYS = 14
export const FINE_DAILY_RATE = 0.5

function toIdValue(value) {
  if (value === undefined || value === null || value === '') {
    return value
  }
  const number = Number(value)
  return Number.isInteger(number) ? number : value
}

function normalizeDateValue(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  return value
}

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const status = String(value).trim()
  if (!LOAN_STATUSES.includes(status)) {
    throw new ValidationError("Invalid value for parameter 'status'", { field: 'status' })
  }
  return status
}

function normalizeUserIdFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const number = Number(value)
  if (!Number.isInteger(number)) {
    throw new ValidationError("Invalid value for parameter 'userId'", { field: 'userId' })
  }
  // Any parsed Long is accepted; a non-existent id simply matches no rows, just
  // like the backend's `findByUserId` query.
  return number
}

/**
 * `LoanIssueRequest` only marks the ids `@NotNull`; it does not require them to
 * be positive. Keeping the same rule means an id of 0 or below falls through to
 * the service and produces the backend's "not found" error rather than a
 * different validation message.
 */
function requireLongField(validator, field) {
  const value = validator.record[field]
  if (value === undefined || value === null) {
    validator.addError(field, `${field} is required`)
  } else if (!Number.isInteger(value)) {
    validator.addError(field, `${field} must be an integer`)
  }
  return validator
}

function validateIssuePayload(payload) {
  const candidate = {
    userId: toIdValue(payload?.userId),
    bookCopyId: toIdValue(payload?.bookCopyId),
    dueDate: normalizeDateValue(payload?.dueDate),
  }
  const validator = new Validator(candidate, 'loan')
  requireLongField(validator, 'userId')
  requireLongField(validator, 'bookCopyId')
  validator.optionalDateOnly('dueDate')
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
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

/** Map a stored loan to the backend's `LoanResponse`, computing overdue live. */
export function toLoanResponse(loan, db, referenceDate = toDateOnly(new Date())) {
  const user = usersRepository.findById(db, loan.userId)
  const copy = bookCopiesRepository.findById(db, loan.bookCopyId)
  const book = copy === null ? null : booksRepository.findById(db, copy.bookId)

  const overdue =
    loan.status === 'ACTIVE' &&
    loan.dueDate !== null &&
    loan.dueDate !== undefined &&
    isAfterDateOnly(referenceDate, loan.dueDate)
  const daysOverdue = overdue ? Math.max(daysBetweenDateOnly(loan.dueDate, referenceDate), 0) : 0

  return {
    id: loan.id,
    userId: user?.id ?? loan.userId ?? null,
    userFullName: user?.fullName ?? null,
    bookCopyId: copy?.id ?? loan.bookCopyId ?? null,
    copyCode: copy?.copyCode ?? null,
    bookId: book?.id ?? copy?.bookId ?? null,
    bookTitle: book?.title ?? null,
    issueDate: loan.issueDate,
    dueDate: loan.dueDate,
    returnDate: loan.returnDate ?? null,
    status: loan.status,
    overdue,
    daysOverdue,
    createdAt: loan.createdAt,
    version: loan.version,
  }
}

/**
 * Synchronous issue used inside an existing `mutate()` draft.
 *
 * `BookRequestService.approve` calls this so the request status, the new loan,
 * and the copy status all commit in one atomic Local Storage write. Returns the
 * stored loan record (not the response DTO).
 */
export function issueWithinDraft(draft, { userId, bookCopyId, dueDate = null }) {
  const user = usersRepository.findById(draft, userId)
  if (!user) {
    throw new InvalidReferenceError(`User not found with id ${userId}`)
  }
  if (!user.active) {
    throw new ConflictError(`User ${user.id} is inactive and cannot borrow`)
  }

  const copy = bookCopiesRepository.findById(draft, bookCopyId)
  if (!copy) {
    throw new InvalidReferenceError(`Book copy not found with id ${bookCopyId}`)
  }
  if (copy.status !== 'AVAILABLE') {
    throw new ConflictError(
      `Book copy ${copy.id} is not available for loan (status: ${copy.status})`,
    )
  }
  if (draft.loans.some((loan) => loan.bookCopyId === copy.id && loan.status === 'ACTIVE')) {
    throw new DuplicateResourceError(`Book copy ${copy.id} already has an active loan`)
  }

  const issueDate = toDateOnly(new Date())
  const resolvedDueDate =
    dueDate !== null && dueDate !== undefined
      ? dueDate
      : toDateOnly(addDays(issueDate, DEFAULT_LOAN_DURATION_DAYS))
  if (!isDateOnlyString(resolvedDueDate) || !isAfterDateOnly(resolvedDueDate, issueDate)) {
    throw new InvalidReferenceError('Due date must be after the issue date')
  }

  bookCopiesRepository.update(draft, copy.id, { status: 'LOANED' })

  return loansRepository.insert(draft, {
    userId: user.id,
    bookCopyId: copy.id,
    issueDate,
    dueDate: resolvedDueDate,
    returnDate: null,
    status: 'ACTIVE',
    createdAt: nowTimestamp(),
  })
}

function overdueDays(dueDate, referenceDate) {
  if (!dueDate || !referenceDate) {
    return 0
  }
  const days = daysBetweenDateOnly(dueDate, referenceDate)
  return Math.max(days, 0)
}

function calculateFineAmount(daysOverdue) {
  if (!Number.isFinite(daysOverdue) || daysOverdue <= 0) {
    return roundMoney(0)
  }
  return roundMoney(daysOverdue * FINE_DAILY_RATE)
}

function assessFineWithinDraft(draft, loan, returnDate) {
  const days = overdueDays(loan.dueDate, returnDate)
  if (days <= 0) {
    return null
  }
  const amount = calculateFineAmount(days)
  const existing = finesRepository.findOneByLoanId(draft, loan.id)
  if (!existing) {
    return finesRepository.insert(draft, {
      loanId: loan.id,
      amount,
      status: 'UNPAID',
      assessedAt: nowTimestamp(),
      paidAt: null,
    })
  }
  if (existing.status === 'UNPAID') {
    return finesRepository.update(draft, existing.id, { amount })
  }
  return existing
}

/** POST /loans - staff only. Updates the copy and creates the loan atomically. */
export async function issueLoan(payload = {}) {
  requireStaff()
  const candidate = validateIssuePayload(payload)

  return mutate((draft) => {
    const loan = issueWithinDraft(draft, candidate)
    return toLoanResponse(loan, draft, toDateOnly(new Date()))
  })
}

/**
 * POST /loans/{id}/return - staff only.
 *
 * Atomic: marks the loan RETURNED, releases the copy to AVAILABLE, and
 * creates/refreshes an UNPAID fine when overdue. Existing PAID/WAIVED fines are
 * never overwritten.
 */
export async function returnLoan(id) {
  requireStaff()
  const db = requireDatabase()
  const existing = loansRepository.findById(db, id)
  if (!existing) {
    throw new NotFoundError(`Loan not found with id ${id}`)
  }
  if (existing.status === 'RETURNED') {
    throw new ConflictError(`Loan ${id} has already been returned`)
  }
  if (existing.status !== 'ACTIVE' && existing.status !== 'OVERDUE') {
    throw new ConflictError(`Loan ${id} cannot be returned from status ${existing.status}`)
  }

  return mutate((draft) => {
    const loan = loansRepository.findById(draft, id)
    if (!loan) {
      throw new NotFoundError(`Loan not found with id ${id}`)
    }
    if (loan.status === 'RETURNED') {
      throw new ConflictError(`Loan ${id} has already been returned`)
    }
    if (loan.status !== 'ACTIVE' && loan.status !== 'OVERDUE') {
      throw new ConflictError(`Loan ${id} cannot be returned from status ${loan.status}`)
    }

    const returnDate = toDateOnly(new Date())
    const updatedLoan = loansRepository.update(draft, loan.id, {
      returnDate,
      status: 'RETURNED',
    })

    const fine = assessFineWithinDraft(draft, updatedLoan, returnDate)

    const copy = bookCopiesRepository.findById(draft, updatedLoan.bookCopyId)
    if (copy) {
      bookCopiesRepository.update(draft, copy.id, { status: 'AVAILABLE' })
    }

    return {
      loan: toLoanResponse(updatedLoan, draft, returnDate),
      fine: fine ? toFineResponse(fine, draft) : null,
    }
  })
}

/** GET /loans - staff only, optional `status` and `userId`, OVERDUE computed live. */
export async function listLoans(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)
  const userId = normalizeUserIdFilter(params.userId)
  const today = toDateOnly(new Date())

  const matches = db.loans.filter((loan) => {
    if (userId !== null && loan.userId !== userId) {
      return false
    }
    if (status === null) {
      return true
    }
    if (status === 'OVERDUE') {
      // The persisted status stays ACTIVE; overdue is a computed condition.
      return loan.status === 'ACTIVE' && isAfterDateOnly(today, loan.dueDate)
    }
    return loan.status === status
  })

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((loan) => toLoanResponse(loan, db, today)),
  }
}

/** GET /loans/mine - the authenticated user's own loans. */
export async function listMyLoans(params = {}) {
  const session = requireSession()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)
  const today = toDateOnly(new Date())

  const matches = db.loans.filter(
    (loan) =>
      loan.userId === session.user.id && (status === null || loan.status === status),
  )

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((loan) => toLoanResponse(loan, db, today)),
  }
}

/** GET /loans/overdue - staff-only, active loans past their due date. */
export async function listOverdueLoans(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const today = toDateOnly(new Date())

  const matches = db.loans.filter(
    (loan) => loan.status === 'ACTIVE' && isAfterDateOnly(today, loan.dueDate),
  )

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((loan) => toLoanResponse(loan, db, today)),
  }
}

/** GET /loans/{id} - members only see their own; staff see any. */
export async function getLoan(id) {
  const session = requireSession()
  const db = requireDatabase()
  const loan = loansRepository.findById(db, id)
  if (!loan) {
    throw new NotFoundError(`Loan not found with id ${id}`)
  }
  if (session.user.role === 'MEMBER' && loan.userId !== session.user.id) {
    // 404 rather than 403 so the endpoint does not reveal another member's loan.
    throw new NotFoundError(`Loan not found with id ${id}`)
  }
  return toLoanResponse(loan, db, toDateOnly(new Date()))
}
