import { mutate } from '../storage/db.js'
import { bookRequestsRepository } from '../repositories/bookRequests.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { booksRepository } from '../repositories/books.js'
import { loansRepository } from '../repositories/loans.js'
import { usersRepository } from '../repositories/users.js'
import {
  ConflictError,
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ValidationError,
} from '../lib/errors.js'
import { BOOK_REQUEST_STATUSES } from '../lib/enums.js'
import { Validator } from '../lib/validation.js'
import { paginate } from '../lib/pagination.js'
import { nowTimestamp } from '../repositories/helpers.js'
import { requireDatabase, requireSession, requireStaff } from './support.js'
import { issueWithinDraft } from './loanService.js'

/**
 * Local book-request service.
 *
 * Mirrors the old `BookRequestService`: an authenticated user creates a PENDING
 * request for a book, staff list every request and approve/reject it, and an
 * approval issues an available copy and links the new loan back to the request.
 * Approval runs inside a single `mutate()` together with the issue, so the
 * request status, copy status, and loan are all-or-nothing.
 *
 * Students can only see their own requests; a non-owner receives 404 so the
 * endpoint does not reveal another student's request. Staff see all.
 */

function toIdValue(value) {
  if (value === undefined || value === null || value === '') {
    return value
  }
  const number = Number(value)
  return Number.isInteger(number) ? number : value
}

function normalizeOptionalId(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  return toIdValue(value)
}

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const status = String(value).trim()
  if (!BOOK_REQUEST_STATUSES.includes(status)) {
    throw new ValidationError("Invalid value for parameter 'status'", { field: 'status' })
  }
  return status
}

/**
 * The backend DTOs use plain `Long` ids: `BookRequestCreateRequest.bookId` is
 * `@NotNull` but not `@Positive`, and `BookRequestApproveRequest.bookCopyId` is
 * optional with no constraint. Mirroring that lets a 0/negative id reach the
 * service and produce the same "not found" errors.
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

function optionalLongField(validator, field) {
  const value = validator.record[field]
  if (value !== undefined && value !== null && !Number.isInteger(value)) {
    validator.addError(field, `${field} must be an integer`)
  }
  return validator
}

function validateCreatePayload(payload) {
  const candidate = { bookId: toIdValue(payload?.bookId) }
  const validator = new Validator(candidate, 'book request')
  requireLongField(validator, 'bookId')
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function validateApprovePayload(payload) {
  const candidate = { bookCopyId: normalizeOptionalId(payload?.bookCopyId) }
  const validator = new Validator(candidate, 'book request approval')
  optionalLongField(validator, 'bookCopyId')
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function validateRejectPayload(payload) {
  const candidate = { note: payload?.note ?? null }
  const validator = new Validator(candidate, 'book request rejection')
  validator.optionalString('note', { max: 500 })
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

/** Map a stored request to the backend's `BookRequestResponse`. */
export function toBookRequestResponse(request, db) {
  const user = usersRepository.findById(db, request.userId)
  const book = booksRepository.findById(db, request.bookId)
  const decider =
    request.decidedById === null || request.decidedById === undefined
      ? null
      : usersRepository.findById(db, request.decidedById)
  const loan =
    request.loanId === null || request.loanId === undefined
      ? null
      : loansRepository.findById(db, request.loanId)

  return {
    id: request.id,
    userId: user?.id ?? request.userId ?? null,
    userFullName: user?.fullName ?? null,
    bookId: book?.id ?? request.bookId ?? null,
    bookTitle: book?.title ?? null,
    bookIsbn: book?.isbn ?? null,
    status: request.status,
    requestedAt: request.requestedAt,
    decidedAt: request.decidedAt ?? null,
    decidedById: decider?.id ?? request.decidedById ?? null,
    decidedByName: decider?.fullName ?? null,
    decisionNote: request.decisionNote ?? null,
    loanId: loan?.id ?? null,
    loanDueDate: loan?.dueDate ?? null,
    loanStatus: loan?.status ?? null,
    version: request.version,
  }
}

function requireRequest(db, id) {
  const request = bookRequestsRepository.findById(db, id)
  if (!request) {
    throw new NotFoundError(`Book request not found with id ${id}`)
  }
  return request
}

function assertVisible(request, session) {
  if (session.user.role === 'MEMBER' && request.userId !== session.user.id) {
    // 404 rather than 403 so the endpoint does not reveal another student's request.
    throw new NotFoundError(`Book request not found with id ${request.id}`)
  }
}

function assertPending(request, action) {
  if (request.status !== 'PENDING') {
    throw new ConflictError(
      `Book request ${request.id} cannot be ${action} from status ${request.status}`,
    )
  }
}

/**
 * Chooses the copy to issue. A specific copy id must belong to the requested
 * book; otherwise the first AVAILABLE copy of the book is used. Availability and
 * duplicate-active-loan checks are enforced by `issueWithinDraft`.
 */
function resolveAvailableCopy(draft, book, copyId) {
  if (copyId !== null && copyId !== undefined) {
    const copy = bookCopiesRepository.findById(draft, copyId)
    if (!copy) {
      throw new InvalidReferenceError(`Book copy not found with id ${copyId}`)
    }
    if (copy.bookId !== book.id) {
      throw new InvalidReferenceError(
        `Book copy ${copyId} does not belong to book ${book.id}`,
      )
    }
    return copy
  }

  const available = bookCopiesRepository.findByBookIdAndStatus(draft, book.id, 'AVAILABLE')
  if (available.length === 0) {
    throw new ConflictError(
      `No copies of "${book.title}" are currently available for approval`,
    )
  }
  return available[0]
}

/** POST /book-requests — any authenticated user requests a book as PENDING. */
export async function createBookRequest(payload = {}) {
  const session = requireSession()
  const candidate = validateCreatePayload(payload)

  return mutate((draft) => {
    const user = usersRepository.findById(draft, session.user.id)
    if (!user) {
      throw new NotFoundError(`User not found with id ${session.user.id}`)
    }
    if (!user.active) {
      throw new ConflictError(`User ${user.id} is inactive and cannot request books`)
    }

    const book = booksRepository.findById(draft, candidate.bookId)
    if (!book) {
      throw new InvalidReferenceError(`Book not found with id ${candidate.bookId}`)
    }

    if (bookRequestsRepository.findPendingByUserAndBook(draft, user.id, book.id)) {
      throw new DuplicateResourceError(
        `You already have a pending request for book ${book.id}`,
      )
    }

    const created = bookRequestsRepository.insert(draft, {
      userId: user.id,
      bookId: book.id,
      status: 'PENDING',
      requestedAt: nowTimestamp(),
      decidedAt: null,
      decidedById: null,
      decisionNote: null,
      loanId: null,
    })
    return toBookRequestResponse(created, draft)
  })
}

/** GET /book-requests/mine — the authenticated user's own requests. */
export async function listMyBookRequests(params = {}) {
  const session = requireSession()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)

  const matches = bookRequestsRepository
    .findByUserId(db, session.user.id)
    .filter((request) => status === null || request.status === status)

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((request) => toBookRequestResponse(request, db)),
  }
}

/** GET /book-requests — staff-only listing with an optional status filter. */
export async function listBookRequests(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)

  const matches =
    status === null
      ? db.bookRequests
      : bookRequestsRepository.findByStatus(db, status)

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((request) => toBookRequestResponse(request, db)),
  }
}

/** GET /book-requests/{id} — members only see their own; staff see any. */
export async function getBookRequest(id) {
  const session = requireSession()
  const db = requireDatabase()
  const request = requireRequest(db, id)
  assertVisible(request, session)
  return toBookRequestResponse(request, db)
}

/**
 * POST /book-requests/{id}/approve — staff-only.
 *
 * Issues an available copy and links the loan to the request in one atomic
 * `mutate()`. Any failure (already decided, no available copy, copy of another
 * book, inactive borrower, bad state) discards the whole draft.
 */
export async function approveBookRequest(id, payload = {}) {
  const session = requireStaff()
  const candidate = validateApprovePayload(payload)

  return mutate((draft) => {
    const request = requireRequest(draft, id)
    assertPending(request, 'approved')

    const book = booksRepository.findById(draft, request.bookId)
    if (!book) {
      throw new InvalidReferenceError(`Book not found with id ${request.bookId}`)
    }

    const copy = resolveAvailableCopy(draft, book, candidate.bookCopyId)
    const loan = issueWithinDraft(draft, {
      userId: request.userId,
      bookCopyId: copy.id,
      dueDate: null,
    })

    const decider = usersRepository.findById(draft, session.user.id)
    if (!decider) {
      throw new NotFoundError(`User not found with id ${session.user.id}`)
    }

    const approved = bookRequestsRepository.update(draft, request.id, {
      status: 'APPROVED',
      decidedAt: nowTimestamp(),
      decidedById: decider.id,
      decisionNote: request.decisionNote ?? null,
      loanId: loan.id,
    })
    return toBookRequestResponse(approved, draft)
  })
}

/** POST /book-requests/{id}/reject — staff-only, pending only, optional note. */
export async function rejectBookRequest(id, payload = {}) {
  const session = requireStaff()
  const candidate = validateRejectPayload(payload)

  return mutate((draft) => {
    const request = requireRequest(draft, id)
    assertPending(request, 'rejected')

    const decider = usersRepository.findById(draft, session.user.id)
    if (!decider) {
      throw new NotFoundError(`User not found with id ${session.user.id}`)
    }

    const rejected = bookRequestsRepository.update(draft, request.id, {
      status: 'REJECTED',
      decidedAt: nowTimestamp(),
      decidedById: decider.id,
      decisionNote: candidate.note,
    })
    return toBookRequestResponse(rejected, draft)
  })
}
