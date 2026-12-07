import { mutate } from '../storage/db.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { booksRepository } from '../repositories/books.js'
import { loansRepository } from '../repositories/loans.js'
import {
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ResourceInUseError,
  ValidationError,
} from '../lib/errors.js'
import { BOOK_COPY_STATUSES } from '../lib/enums.js'
import { Validator } from '../lib/validation.js'
import { nowTimestamp } from '../repositories/helpers.js'
import { requireDatabase, requireSession, requireStaff } from './support.js'

/**
 * Local book-copy service.
 *
 * Mirrors the old `BookCopyService`: copy-code uniqueness, book resolution,
 * status/book filters, and the loan delete guard. Copy reads require any
 * authenticated session; writes require a LIBRARIAN or ADMIN session.
 */

function toIdValue(value) {
  if (value === undefined || value === null || value === '') {
    return value
  }
  const number = Number(value)
  return Number.isInteger(number) ? number : value
}

export function toBookCopyResponse(copy, db) {
  const book =
    copy.bookId === undefined || copy.bookId === null
      ? null
      : booksRepository.findById(db, copy.bookId)
  return {
    id: copy.id,
    copyCode: copy.copyCode,
    bookId: book?.id ?? copy.bookId ?? null,
    bookTitle: book?.title ?? null,
    status: copy.status,
    acquiredAt: copy.acquiredAt,
    version: copy.version,
  }
}

function validateCopy(payload) {
  const candidate = {
    copyCode: payload?.copyCode,
    bookId: toIdValue(payload?.bookId),
    status: payload?.status,
  }
  const validator = new Validator(candidate, 'book copy')
  validator
    .requiredString('copyCode', { max: 50 })
    .requiredId('bookId')
    .requiredEnum('status', BOOK_COPY_STATUSES)
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function assertCopyCodeAvailable(db, copyCode, exceptId = null) {
  const existing = bookCopiesRepository.findByCopyCode(db, copyCode)
  if (existing && existing.id !== exceptId) {
    throw new DuplicateResourceError(`Book copy with code '${copyCode}' already exists`)
  }
}

function resolveBook(db, bookId) {
  const book = booksRepository.findById(db, bookId)
  if (!book) {
    throw new InvalidReferenceError(`Book not found with id ${bookId}`)
  }
  return book
}

function normalizeBookIdFilter(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  const number = Number(value)
  if (!Number.isInteger(number) || number <= 0) {
    throw new ValidationError("Invalid value for parameter 'bookId'", { field: 'bookId' })
  }
  return number
}

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (!BOOK_COPY_STATUSES.includes(value)) {
    throw new ValidationError("Invalid value for parameter 'status'", { field: 'status' })
  }
  return value
}

export async function listBookCopies(params = {}) {
  requireSession()
  const db = requireDatabase()
  const bookId = normalizeBookIdFilter(params.bookId)
  const status = normalizeStatusFilter(params.status)
  const page = bookCopiesRepository.page(
    db,
    (copy) =>
      (bookId === null || copy.bookId === bookId) && (status === null || copy.status === status),
    params,
  )
  return {
    ...page,
    content: page.content.map((copy) => toBookCopyResponse(copy, db)),
  }
}

export async function getBookCopy(id) {
  requireSession()
  const db = requireDatabase()
  const copy = bookCopiesRepository.findById(db, id)
  if (!copy) {
    throw new NotFoundError(`Book copy not found with id ${id}`)
  }
  return toBookCopyResponse(copy, db)
}

export async function createBookCopy(payload = {}) {
  requireStaff()
  const candidate = validateCopy(payload)

  return mutate((draft) => {
    assertCopyCodeAvailable(draft, candidate.copyCode)
    resolveBook(draft, candidate.bookId)
    const created = bookCopiesRepository.insert(draft, {
      ...candidate,
      acquiredAt: nowTimestamp(),
    })
    return toBookCopyResponse(created, draft)
  })
}

export async function updateBookCopy(id, payload = {}) {
  requireStaff()
  const candidate = validateCopy(payload)

  return mutate((draft) => {
    const existing = bookCopiesRepository.findById(draft, id)
    if (!existing) {
      throw new NotFoundError(`Book copy not found with id ${id}`)
    }
    assertCopyCodeAvailable(draft, candidate.copyCode, existing.id)
    resolveBook(draft, candidate.bookId)
    const updated = bookCopiesRepository.update(draft, existing.id, candidate)
    return toBookCopyResponse(updated, draft)
  })
}

export async function deleteBookCopy(id) {
  requireStaff()

  return mutate((draft) => {
    const copy = bookCopiesRepository.findById(draft, id)
    if (!copy) {
      throw new NotFoundError(`Book copy not found with id ${id}`)
    }
    if (loansRepository.existsByBookCopyId(draft, copy.id)) {
      throw new ResourceInUseError(
        `Book copy ${copy.id} cannot be deleted because loans reference it`,
      )
    }
    bookCopiesRepository.remove(draft, copy.id)
  })
}
