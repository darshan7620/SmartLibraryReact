import { createRepository } from './base.js'
import {
  normalizeId,
  nowTimestamp,
  requireReference,
  trimOrNull,
} from './helpers.js'
import { isAfterDateOnly, toDateOnly } from '../lib/clock.js'
import { LOAN_STATUSES } from '../lib/enums.js'
import { ResourceInUseError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    userId: normalizeId(data.userId),
    bookCopyId: normalizeId(data.bookCopyId),
    issueDate: trimOrNull(data.issueDate),
    dueDate: trimOrNull(data.dueDate),
    returnDate: trimOrNull(data.returnDate),
    status: data.status ?? 'ACTIVE',
    createdAt: trimOrNull(data.createdAt) ?? nowTimestamp(),
  }
}

function validate(db, loan) {
  const validator = new Validator(loan, 'loan')
  validator
    .requiredId('userId')
    .requiredId('bookCopyId')
    .requiredDateOnly('issueDate')
    .requiredDateOnly('dueDate')
    .optionalDateOnly('returnDate')
    .requiredEnum('status', LOAN_STATUSES)
    .requiredDateTime('createdAt')
    .throwIfInvalid()

  requireReference(db, 'users', loan.userId, 'User')
  requireReference(db, 'bookCopies', loan.bookCopyId, 'Book copy')
}

function beforeRemove(db, loan) {
  if (db.fines.some((fine) => fine.loanId === loan.id)) {
    throw new ResourceInUseError(`Loan ${loan.id} cannot be deleted because fines reference it`)
  }
}

export const loansRepository = {
  ...createRepository({
    key: 'loans',
    counter: 'loan',
    entity: 'Loan',
    normalize,
    validate,
    beforeRemove,
  }),

  findByUserId(db, userId) {
    const id = Number(userId)
    return db.loans.filter((loan) => loan.userId === id)
  },

  findByBookCopyId(db, bookCopyId) {
    const id = Number(bookCopyId)
    return db.loans.filter((loan) => loan.bookCopyId === id)
  },

  findByStatus(db, status) {
    return db.loans.filter((loan) => loan.status === status)
  },

  findActiveByBookCopyId(db, bookCopyId) {
    const id = Number(bookCopyId)
    return (
      db.loans.find(
        (loan) =>
          loan.bookCopyId === id && (loan.status === 'ACTIVE' || loan.status === 'OVERDUE'),
      ) ?? null
    )
  },

  findActiveByUserId(db, userId) {
    const id = Number(userId)
    return db.loans.filter(
      (loan) => loan.userId === id && (loan.status === 'ACTIVE' || loan.status === 'OVERDUE'),
    )
  },

  findOverdue(db, asOfDate = toDateOnly(new Date())) {
    return db.loans.filter(
      (loan) => loan.status === 'ACTIVE' && isAfterDateOnly(asOfDate, loan.dueDate),
    )
  },

  existsByBookCopyId(db, bookCopyId) {
    return this.findByBookCopyId(db, bookCopyId).length > 0
  },

  existsByUserId(db, userId) {
    return this.findByUserId(db, userId).length > 0
  },
}
