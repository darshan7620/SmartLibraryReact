import { DuplicateResourceError, NotFoundError, ValidationError } from '../lib/errors.js'
import { paginate } from '../lib/pagination.js'
import {
  findById as findRecordById,
  findIndexById,
  nextId,
  normalizeId,
  requireId,
} from './helpers.js'

/**
 * Build a repository over one collection of the in-memory document.
 *
 * Repository methods take the document (or draft) as their first argument. Reads
 * never touch Local Storage directly; callers obtain the document through
 * `readDb()` or run inside `mutate(draft => ...)`. That keeps multi-collection
 * operations in a single atomic write, matching the old service transactions.
 */
export function createRepository({
  key,
  counter,
  entity,
  normalize = (db, data) => data,
  validate = () => {},
  beforeUpdate = null,
  beforeRemove = null,
}) {
  function collection(db) {
    const records = db?.[key]
    if (!Array.isArray(records)) {
      throw new ValidationError(`Document collection '${key}' is missing`)
    }
    return records
  }

  function getById(db, id) {
    return findRecordById(collection(db), id)
  }

  function requireById(db, id) {
    const record = getById(db, id)
    if (!record) {
      throw new NotFoundError(`${entity} not found with id ${id}`)
    }
    return record
  }

  function insert(db, data = {}) {
    const records = collection(db)
    const normalized = normalize(db, { ...data })
    // Spread the input first so optional fields (for example the display names
    // stored for readability) survive normalization; normalized core fields win.
    const candidate = { ...data, ...normalized }
    if (!candidate || typeof candidate !== 'object') {
      throw new ValidationError(`Invalid ${entity}`)
    }

    if (candidate.id === undefined || candidate.id === null) {
      candidate.id = nextId(db, counter)
    } else {
      const explicitId = normalizeId(candidate.id)
      if (explicitId === null) {
        throw new ValidationError(`${entity} id must be a positive integer`, { field: 'id' })
      }
      if (findRecordById(records, explicitId)) {
        throw new DuplicateResourceError(`${entity} with id ${explicitId} already exists`)
      }
      candidate.id = explicitId
      if (explicitId > (db.counters[counter] ?? 0)) {
        db.counters[counter] = explicitId
      }
    }

    if (candidate.version === undefined || candidate.version === null) {
      candidate.version = 0
    }

    validate(db, candidate)
    records.push(candidate)
    return candidate
  }

  function update(db, id, patch = {}) {
    const numericId = requireId(id)
    const records = collection(db)
    const index = findIndexById(records, numericId)
    if (index === -1) {
      throw new NotFoundError(`${entity} not found with id ${numericId}`)
    }
    const existing = records[index]
    const merged = { ...existing, ...patch, id: existing.id }
    const candidate = { ...merged, ...normalize(db, merged) }
    candidate.id = existing.id
    candidate.version = (existing.version ?? 0) + 1
    if (beforeUpdate) {
      beforeUpdate(db, candidate, existing)
    }
    validate(db, candidate)
    records[index] = candidate
    return candidate
  }

  function remove(db, id) {
    const numericId = requireId(id)
    const records = collection(db)
    const index = findIndexById(records, numericId)
    if (index === -1) {
      throw new NotFoundError(`${entity} not found with id ${numericId}`)
    }
    const record = records[index]
    if (beforeRemove) {
      beforeRemove(db, record)
    }
    records.splice(index, 1)
    return record
  }

  function findBy(db, predicate) {
    return collection(db).find(predicate) ?? null
  }

  function filter(db, predicate) {
    return collection(db).filter(predicate)
  }

  function count(db, predicate) {
    if (!predicate) {
      return collection(db).length
    }
    return collection(db).filter(predicate).length
  }

  function exists(db, predicate) {
    return collection(db).some(predicate)
  }

  function page(db, predicate, options = {}) {
    const records = predicate ? collection(db).filter(predicate) : collection(db)
    return paginate(records, options)
  }

  function insertMany(db, rows) {
    return rows.map((row) => insert(db, row))
  }

  return {
    key,
    counter,
    entity,
    all: (db) => collection(db),
    list: (db) => [...collection(db)],
    findById: getById,
    requireById,
    findBy,
    filter,
    count,
    exists,
    page,
    nextId: (db) => nextId(db, counter),
    insert,
    insertMany,
    update,
    remove,
    normalize,
  }
}
