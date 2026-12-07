import {
  DuplicateResourceError,
  InvalidReferenceError,
  ValidationError,
} from '../lib/errors.js'
import { toLocalDateTime } from '../lib/clock.js'

export function normalizeId(value) {
  if (typeof value === 'string' && value.trim() === '') {
    return null
  }
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

export function requireId(value, label = 'id') {
  const id = normalizeId(value)
  if (id === null) {
    throw new ValidationError(`${label} must be a positive integer`, { field: label })
  }
  return id
}

export function findById(records, id) {
  const numericId = normalizeId(id)
  if (numericId === null) {
    return null
  }
  return records.find((record) => record.id === numericId) ?? null
}

export function findIndexById(records, id) {
  const numericId = normalizeId(id)
  if (numericId === null) {
    return -1
  }
  return records.findIndex((record) => record.id === numericId)
}

export function nextId(db, counterKey) {
  const current = db.counters?.[counterKey] ?? 0
  const next = current + 1
  db.counters[counterKey] = next
  return next
}

export function bumpVersion(record) {
  record.version = (record.version ?? 0) + 1
  return record
}

export function nowTimestamp() {
  return toLocalDateTime(new Date())
}

export function trimOrNull(value) {
  if (value === undefined || value === null) {
    return null
  }
  const text = String(value).trim()
  return text === '' ? null : text
}

export function trimRequired(value) {
  if (value === undefined || value === null) {
    return ''
  }
  return String(value).trim()
}

export function sameText(left, right) {
  return trimOrNull(left)?.toLowerCase() === trimOrNull(right)?.toLowerCase()
}

/**
 * Ensure a referenced collection contains the id. Throws the same
 * `InvalidReferenceException` shape (HTTP 400) the backend used.
 */
export function requireReference(db, collection, id, label) {
  const numericId = normalizeId(id)
  if (numericId === null || !findById(db[collection], numericId)) {
    throw new InvalidReferenceError(`${label} not found with id ${id}`)
  }
  return numericId
}

/** Throw `409` when another record already uses a natural key. */
export function assertUniqueField(db, collection, field, value, message, { exceptId = null } = {}) {
  const key = trimOrNull(value)?.toLowerCase()
  if (key === null) {
    return
  }
  const duplicate = db[collection].find(
    (record) =>
      record.id !== exceptId &&
      trimOrNull(record[field])?.toLowerCase() === key,
  )
  if (duplicate) {
    throw new DuplicateResourceError(message)
  }
}
