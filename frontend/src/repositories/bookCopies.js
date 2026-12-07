import { createRepository } from './base.js'
import {
  assertUniqueField,
  nowTimestamp,
  normalizeId,
  requireReference,
  trimOrNull,
  trimRequired,
} from './helpers.js'
import { BOOK_COPY_STATUSES } from '../lib/enums.js'
import { ResourceInUseError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    copyCode: trimRequired(data.copyCode),
    bookId: normalizeId(data.bookId),
    status: data.status ?? 'AVAILABLE',
    acquiredAt: trimOrNull(data.acquiredAt) ?? nowTimestamp(),
  }
}

function validate(db, copy) {
  const validator = new Validator(copy, 'book copy')
  validator
    .requiredString('copyCode', { max: 50 })
    .requiredId('bookId')
    .requiredEnum('status', BOOK_COPY_STATUSES)
    .requiredDateTime('acquiredAt')
    .throwIfInvalid()

  requireReference(db, 'books', copy.bookId, 'Book')
  assertUniqueField(
    db,
    'bookCopies',
    'copyCode',
    copy.copyCode,
    `Book copy with code '${copy.copyCode}' already exists`,
    { exceptId: copy.id },
  )
}

function beforeRemove(db, copy) {
  if (db.loans.some((loan) => loan.bookCopyId === copy.id)) {
    throw new ResourceInUseError(
      `Book copy ${copy.id} cannot be deleted because loans reference it`,
    )
  }
}

export const bookCopiesRepository = {
  ...createRepository({
    key: 'bookCopies',
    counter: 'bookCopy',
    entity: 'Book copy',
    normalize,
    validate,
    beforeRemove,
  }),

  findByCopyCode(db, copyCode) {
    const key = trimOrNull(copyCode)
    if (key === null) {
      return null
    }
    return db.bookCopies.find((copy) => copy.copyCode === key) ?? null
  },

  existsByCopyCode(db, copyCode, { exceptId = null } = {}) {
    const found = this.findByCopyCode(db, copyCode)
    return found !== null && found.id !== exceptId
  },

  findByBookId(db, bookId) {
    const id = Number(bookId)
    return db.bookCopies.filter((copy) => copy.bookId === id)
  },

  findByStatus(db, status) {
    return db.bookCopies.filter((copy) => copy.status === status)
  },

  findByBookIdAndStatus(db, bookId, status) {
    const id = Number(bookId)
    return db.bookCopies.filter((copy) => copy.bookId === id && copy.status === status)
  },

  findAvailableByBookId(db, bookId) {
    return this.findByBookIdAndStatus(db, bookId, 'AVAILABLE')
  },

  countByStatus(db, status) {
    return db.bookCopies.filter((copy) => copy.status === status).length
  },
}
