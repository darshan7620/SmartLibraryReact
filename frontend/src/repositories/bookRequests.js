import { createRepository } from './base.js'
import {
  normalizeId,
  nowTimestamp,
  requireReference,
  trimOrNull,
} from './helpers.js'
import { BOOK_REQUEST_STATUSES } from '../lib/enums.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    userId: normalizeId(data.userId),
    bookId: normalizeId(data.bookId),
    status: data.status ?? 'PENDING',
    requestedAt: trimOrNull(data.requestedAt) ?? nowTimestamp(),
    decidedAt: trimOrNull(data.decidedAt),
    decidedById: normalizeId(data.decidedById),
    decisionNote: trimOrNull(data.decisionNote),
    loanId: normalizeId(data.loanId),
  }
}

function validate(db, request) {
  const validator = new Validator(request, 'book request')
  validator
    .requiredId('userId')
    .requiredId('bookId')
    .requiredEnum('status', BOOK_REQUEST_STATUSES)
    .requiredDateTime('requestedAt')
    .optionalDateTime('decidedAt')
    .optionalId('decidedById')
    .optionalString('decisionNote', { max: 500 })
    .optionalId('loanId')
    .throwIfInvalid()

  requireReference(db, 'users', request.userId, 'User')
  requireReference(db, 'books', request.bookId, 'Book')
  if (request.decidedById !== null) {
    requireReference(db, 'users', request.decidedById, 'Deciding user')
  }
  if (request.loanId !== null) {
    requireReference(db, 'loans', request.loanId, 'Loan')
  }
}

export const bookRequestsRepository = {
  ...createRepository({
    key: 'bookRequests',
    counter: 'bookRequest',
    entity: 'Book request',
    normalize,
    validate,
  }),

  findByUserId(db, userId) {
    const id = Number(userId)
    return db.bookRequests.filter((request) => request.userId === id)
  },

  findByBookId(db, bookId) {
    const id = Number(bookId)
    return db.bookRequests.filter((request) => request.bookId === id)
  },

  findByStatus(db, status) {
    return db.bookRequests.filter((request) => request.status === status)
  },

  findByUserIdAndStatus(db, userId, status) {
    return this.findByUserId(db, userId).filter((request) => request.status === status)
  },

  findPendingByUserAndBook(db, userId, bookId) {
    const numericUserId = Number(userId)
    const numericBookId = Number(bookId)
    return (
      db.bookRequests.find(
        (request) =>
          request.userId === numericUserId &&
          request.bookId === numericBookId &&
          request.status === 'PENDING',
      ) ?? null
    )
  },

  existsByUserId(db, userId) {
    return this.findByUserId(db, userId).length > 0
  },
}
