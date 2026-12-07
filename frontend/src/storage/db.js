import { applyMigrations } from './migrations.js'
import { validateDocument } from './validate.js'
import { DB_BACKUP_KEY, DB_KEY, SCHEMA_VERSION } from './keys.js'
import { buildSeedDocument } from './seed.js'
import {
  StorageCorruptionError,
  StorageQuotaError,
  StorageUnavailableError,
  UnsupportedSchemaVersionError,
} from '../lib/errors.js'

const listeners = new Set()
let storageListenerAttached = false
let storageListener = null
let inFlightInitialization = null

function clone(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value)
  }
  return JSON.parse(JSON.stringify(value))
}

function getStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      throw new Error('window.localStorage is not present')
    }
    return window.localStorage
  } catch (error) {
    throw new StorageUnavailableError('Local storage is not available in this browser', {
      cause: error,
    })
  }
}

function isQuotaError(error) {
  return (
    error &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014)
  )
}

function readRaw(key) {
  try {
    return getStorage().getItem(key)
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      throw error
    }
    throw new StorageUnavailableError(`Could not read '${key}' from local storage`, {
      cause: error,
    })
  }
}

function writeRaw(key, value) {
  try {
    getStorage().setItem(key, value)
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      throw error
    }
    if (isQuotaError(error)) {
      throw new StorageQuotaError(`Could not save '${key}' because local storage is full`, {
        cause: error,
      })
    }
    throw new StorageUnavailableError(`Could not write '${key}' to local storage`, {
      cause: error,
    })
  }
}

function removeRaw(key) {
  try {
    getStorage().removeItem(key)
  } catch (error) {
    if (error instanceof StorageUnavailableError) {
      throw error
    }
    throw new StorageUnavailableError(`Could not remove '${key}' from local storage`, {
      cause: error,
    })
  }
}

function parseAndValidate(raw, source) {
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    throw new StorageCorruptionError(`${source} is not valid JSON`, { cause: error })
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new StorageCorruptionError(`${source} is not a JSON object`)
  }
  if (!Number.isInteger(parsed.schemaVersion)) {
    throw new StorageCorruptionError(`${source} has no integer schemaVersion`)
  }
  if (parsed.schemaVersion > SCHEMA_VERSION) {
    throw new UnsupportedSchemaVersionError(
      `Stored library data schema version ${parsed.schemaVersion} is newer than this app supports (${SCHEMA_VERSION})`,
    )
  }
  if (parsed.schemaVersion < SCHEMA_VERSION) {
    const migrated = applyMigrations(parsed)
    validateDocument(migrated)
    return { document: migrated, migrated: true }
  }
  validateDocument(parsed)
  return { document: parsed, migrated: false }
}

function notify(event) {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch {
      // A subscriber must never break a successful write.
    }
  }
}

function attachStorageListener() {
  if (storageListenerAttached || typeof window === 'undefined' || !window.addEventListener) {
    return
  }
  storageListener = (event) => {
    if (event.key === DB_KEY || event.key === null) {
      notify({ type: 'external', key: event.key })
    }
  }
  window.addEventListener('storage', storageListener)
  storageListenerAttached = true
}

function detachStorageListener() {
  if (!storageListenerAttached || typeof window === 'undefined') {
    return
  }
  window.removeEventListener('storage', storageListener)
  storageListener = null
  storageListenerAttached = false
}

/**
 * Read and validate the data document. Returns `null` when the database has not
 * been created yet.
 *
 * A document from an older schema is backed up, migrated, validated and written
 * back. A corrupt primary document is restored from the backup when possible; if
 * both copies are invalid the error is surfaced and the primary key is left
 * untouched so nothing is silently overwritten.
 */
export function readDb() {
  const raw = readRaw(DB_KEY)
  if (raw === null) {
    return null
  }

  try {
    const { document, migrated } = parseAndValidate(raw, 'smartlibrary.db')
    if (migrated) {
      writeRaw(DB_BACKUP_KEY, raw)
      writeRaw(DB_KEY, JSON.stringify(document))
      notify({ type: 'migrated', key: DB_KEY })
    }
    return clone(document)
  } catch (error) {
    if (error instanceof UnsupportedSchemaVersionError) {
      throw error
    }
    const backupRaw = readRaw(DB_BACKUP_KEY)
    if (backupRaw === null) {
      throw new StorageCorruptionError(
        `Stored library data could not be read and no valid backup exists: ${error.message}`,
        { cause: error },
      )
    }
    try {
      const { document, migrated } = parseAndValidate(backupRaw, 'smartlibrary.db.backup')
      if (migrated) {
        writeRaw(DB_BACKUP_KEY, JSON.stringify(document))
      }
      writeRaw(DB_KEY, JSON.stringify(document))
      notify({ type: 'recovered', key: DB_KEY })
      return clone(document)
    } catch (backupError) {
      throw new StorageCorruptionError(
        `Stored library data and its backup are both invalid: ${error.message}; backup: ${backupError.message}`,
        { cause: error },
      )
    }
  }
}

/**
 * Validate and persist a complete document. Local Storage writes are atomic, so
 * the previous value remains intact if this throws (for example on quota).
 */
export function writeDb(document) {
  const validated = validateDocument(document)
  writeRaw(DB_KEY, JSON.stringify(validated))
  notify({ type: 'local', key: DB_KEY })
  return clone(validated)
}

/**
 * Read-modify-write in one call. The callback receives a deep clone, so a thrown
 * callback leaves the stored document untouched. This is the closest equivalent
 * to the backend's transaction boundary.
 */
export function mutate(callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('mutate requires a callback')
  }
  const current = readDb()
  if (current === null) {
    throw new StorageCorruptionError('The library database has not been initialized')
  }
  const draft = clone(current)
  const result = callback(draft)
  if (result && typeof result.then === 'function') {
    throw new TypeError('mutate callbacks must be synchronous; use initializeDb for seeding')
  }
  validateDocument(draft)
  writeRaw(DB_KEY, JSON.stringify(draft))
  notify({ type: 'local', key: DB_KEY })
  return result
}

/**
 * Create the database on first load, or return the existing one unchanged.
 *
 * Seeding runs asynchronously because password hashing uses Web Crypto. A
 * module-level promise prevents two calls in the same tab from hashing twice, and
 * the document is re-read after the async work so a second tab that seeded first
 * is never overwritten.
 */
export async function initializeDb({ seed = buildSeedDocument } = {}) {
  const existing = readDb()
  if (existing !== null) {
    return existing
  }
  if (inFlightInitialization) {
    return inFlightInitialization
  }
  if (typeof seed !== 'function') {
    throw new TypeError('initializeDb requires a seed function')
  }

  inFlightInitialization = (async () => {
    const document = await seed()
    validateDocument(document)
    const current = readDb()
    if (current !== null) {
      return current
    }
    // Re-validate immediately before writing in case the seed callback mutated
    // the object after its first validation.
    validateDocument(document)
    writeRaw(DB_KEY, JSON.stringify(document))
    notify({ type: 'seeded', key: DB_KEY })
    return clone(document)
  })()

  try {
    return await inFlightInitialization
  } finally {
    inFlightInitialization = null
  }
}

/**
 * Explicit, destructive reset used only by a future "reset demo data" action.
 * It is not called by the application on startup. The existing document is kept
 * as the backup before the new seed is written.
 */
export async function resetDb({ seed = buildSeedDocument, reason = 'manual reset' } = {}) {
  const existing = readRaw(DB_KEY)
  if (existing !== null) {
    writeRaw(DB_BACKUP_KEY, existing)
  }
  const document = await seed()
  validateDocument(document)
  writeRaw(DB_KEY, JSON.stringify(document))
  notify({ type: 'reset', key: DB_KEY, reason })
  return clone(document)
}

/** Remove both the database and its backup. Intended for tests and explicit reset. */
export function clearDb() {
  removeRaw(DB_KEY)
  removeRaw(DB_BACKUP_KEY)
  notify({ type: 'cleared', key: DB_KEY })
}

/**
 * Subscribe to successful data writes. Local writes notify immediately; writes
 * from another tab are delivered through the window `storage` event.
 */
export function subscribe(listener) {
  if (typeof listener !== 'function') {
    throw new TypeError('subscribe requires a listener function')
  }
  listeners.add(listener)
  attachStorageListener()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      detachStorageListener()
    }
  }
}

export function isInitialized() {
  return readRaw(DB_KEY) !== null
}
