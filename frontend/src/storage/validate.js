import {
  COLLECTIONS,
  COUNTER_KEYS,
  SCHEMA_VERSION,
} from './keys.js'
import { StorageCorruptionError, UnsupportedSchemaVersionError } from '../lib/errors.js'
import {
  BOOK_COPY_STATUSES,
  BOOK_REQUEST_STATUSES,
  FINE_STATUSES,
  LOAN_STATUSES,
  RESERVATION_STATUSES,
  ROLES,
} from '../lib/enums.js'

const ENUMS = {
  role: ROLES,
  bookCopyStatus: BOOK_COPY_STATUSES,
  loanStatus: LOAN_STATUSES,
  fineStatus: FINE_STATUSES,
  reservationStatus: RESERVATION_STATUSES,
  bookRequestStatus: BOOK_REQUEST_STATUSES,
}

function corrupt(message) {
  return new StorageCorruptionError(`Stored library data is invalid: ${message}`)
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function indexById(collectionName, records, errors) {
  const index = new Map()
  for (const record of records) {
    if (!isPlainObject(record)) {
      errors.push(`${collectionName} contains a non-object entry`)
      continue
    }
    if (!Number.isInteger(record.id) || record.id <= 0) {
      errors.push(`${collectionName} contains an entry without a positive integer id`)
      continue
    }
    if (index.has(record.id)) {
      errors.push(`${collectionName} contains duplicate id ${record.id}`)
      continue
    }
    index.set(record.id, record)
  }
  return index
}

function requireUniqueField(records, field, label, errors) {
  const seen = new Map()
  for (const record of records) {
    const raw = record?.[field]
    if (raw === undefined || raw === null || raw === '') {
      continue
    }
    const key = String(raw).trim().toLowerCase()
    if (seen.has(key)) {
      errors.push(`${label} '${raw}' is duplicated by records ${seen.get(key)} and ${record.id}`)
    } else {
      seen.set(key, record.id)
    }
  }
}

function requireReference(index, id, label, errors) {
  if (id === undefined || id === null) {
    errors.push(`${label} is missing`)
    return false
  }
  if (!Number.isInteger(id) || !index.has(id)) {
    errors.push(`${label} references missing id ${id}`)
    return false
  }
  return true
}

function requireEnum(record, field, allowed, label, errors) {
  if (!allowed.includes(record?.[field])) {
    errors.push(`${label} has invalid ${field} '${record?.[field]}'`)
  }
}

/**
 * Validate the complete document. This is intentionally strict: it is the last
 * line of defence before writing, and it is also used when reading so a manually
 * edited or partially written document surfaces as a controlled error instead of
 * corrupting the UI.
 */
export function validateDocument(document, { version = SCHEMA_VERSION } = {}) {
  if (!isPlainObject(document)) {
    throw corrupt('the root value is not an object')
  }
  if (document.schemaVersion !== version) {
    if (Number.isInteger(document.schemaVersion) && document.schemaVersion > version) {
      throw new UnsupportedSchemaVersionError(
        `Stored library data schema version ${document.schemaVersion} is newer than this app supports (${version})`,
      )
    }
    throw corrupt(`expected schemaVersion ${version}`)
  }
  if (document.seededAt !== undefined && typeof document.seededAt !== 'string') {
    throw corrupt('seededAt must be a string')
  }
  if (!isPlainObject(document.counters)) {
    throw corrupt('counters is missing')
  }

  const errors = []

  for (const collection of COLLECTIONS) {
    if (!Array.isArray(document[collection])) {
      throw corrupt(`${collection} must be an array`)
    }
    const counterKey = COUNTER_KEYS[collection]
    const counterValue = document.counters[counterKey]
    if (!Number.isInteger(counterValue) || counterValue < 0) {
      throw corrupt(`counter '${counterKey}' must be a non-negative integer`)
    }
  }

  const indexes = {}
  for (const collection of COLLECTIONS) {
    indexes[collection] = indexById(collection, document[collection], errors)
  }

  for (const collection of COLLECTIONS) {
    const records = document[collection]
    const counterKey = COUNTER_KEYS[collection]
    const highestId = records.reduce(
      (max, record) => (Number.isInteger(record?.id) && record.id > max ? record.id : max),
      0,
    )
    if (document.counters[counterKey] < highestId) {
      errors.push(
        `counter '${counterKey}' (${document.counters[counterKey]}) is lower than the highest id (${highestId})`,
      )
    }
    for (const record of records) {
      if (isPlainObject(record) && record.version !== undefined) {
        if (!Number.isInteger(record.version) || record.version < 0) {
          errors.push(`${collection} id ${record.id} has an invalid version`)
        }
      }
    }
  }

  requireUniqueField(document.users, 'email', 'User email', errors)
  requireUniqueField(document.categories, 'name', 'Category name', errors)
  requireUniqueField(document.books, 'isbn', 'Book ISBN', errors)
  requireUniqueField(document.bookCopies, 'copyCode', 'Book copy code', errors)

  for (const user of document.users) {
    requireEnum(user, 'role', ENUMS.role, `User ${user?.id}`, errors)
  }
  for (const book of document.books) {
    // A book may be uncategorised, matching BookRequest's optional categoryId.
    if (book?.categoryId !== undefined && book?.categoryId !== null) {
      requireReference(indexes.categories, book.categoryId, `Book ${book?.id} categoryId`, errors)
    }
  }
  for (const copy of document.bookCopies) {
    requireReference(indexes.books, copy?.bookId, `Book copy ${copy?.id} bookId`, errors)
    requireEnum(copy, 'status', ENUMS.bookCopyStatus, `Book copy ${copy?.id}`, errors)
  }
  for (const loan of document.loans) {
    requireReference(indexes.users, loan?.userId, `Loan ${loan?.id} userId`, errors)
    requireReference(indexes.bookCopies, loan?.bookCopyId, `Loan ${loan?.id} bookCopyId`, errors)
    requireEnum(loan, 'status', ENUMS.loanStatus, `Loan ${loan?.id}`, errors)
  }
  for (const fine of document.fines) {
    requireReference(indexes.loans, fine?.loanId, `Fine ${fine?.id} loanId`, errors)
    requireEnum(fine, 'status', ENUMS.fineStatus, `Fine ${fine?.id}`, errors)
  }
  for (const reservation of document.reservations) {
    requireReference(indexes.users, reservation?.userId, `Reservation ${reservation?.id} userId`, errors)
    requireReference(indexes.books, reservation?.bookId, `Reservation ${reservation?.id} bookId`, errors)
    requireEnum(reservation, 'status', ENUMS.reservationStatus, `Reservation ${reservation?.id}`, errors)
  }
  for (const request of document.bookRequests) {
    requireReference(indexes.users, request?.userId, `Book request ${request?.id} userId`, errors)
    requireReference(indexes.books, request?.bookId, `Book request ${request?.id} bookId`, errors)
    if (request?.decidedById !== undefined && request.decidedById !== null) {
      requireReference(
        indexes.users,
        request.decidedById,
        `Book request ${request?.id} decidedById`,
        errors,
      )
    }
    if (request?.loanId !== undefined && request.loanId !== null) {
      requireReference(indexes.loans, request.loanId, `Book request ${request?.id} loanId`, errors)
    }
    requireEnum(request, 'status', ENUMS.bookRequestStatus, `Book request ${request?.id}`, errors)
  }

  if (errors.length > 0) {
    throw corrupt(errors.join('; '))
  }
  return document
}

export { ENUMS }
