import { SCHEMA_VERSION } from './keys.js'
import { StorageCorruptionError, UnsupportedSchemaVersionError } from '../lib/errors.js'

/**
 * Ordered schema migrations. Each entry transforms a document from `from` to
 * `to` (always `from + 1`). Version 1 is the initial browser schema, so the list
 * is empty today; the runner is implemented now so a future version can be added
 * without changing the storage engine or the repositories.
 */
export const migrations = []

export function migrationPlan(fromVersion, toVersion = SCHEMA_VERSION, available = migrations) {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) {
    throw new StorageCorruptionError(`Invalid stored schema version '${fromVersion}'`)
  }
  if (fromVersion > toVersion) {
    throw new UnsupportedSchemaVersionError(
      `Stored library data schema version ${fromVersion} is newer than this app supports (${toVersion})`,
    )
  }
  if (fromVersion === toVersion) {
    return []
  }
  const plan = []
  let current = fromVersion
  while (current < toVersion) {
    const step = available.find((migration) => migration.from === current)
    if (!step || step.to !== current + 1) {
      throw new StorageCorruptionError(`No migration is available from schema version ${current}`)
    }
    plan.push(step)
    current += 1
  }
  return plan
}

/**
 * Apply migrations to a deep clone of the document. The caller is responsible
 * for writing the returned document and for taking a backup first.
 */
export function applyMigrations(
  document,
  { toVersion = SCHEMA_VERSION, available = migrations } = {},
) {
  const fromVersion = document?.schemaVersion
  if (fromVersion === toVersion) {
    return document
  }
  const plan = migrationPlan(fromVersion, toVersion, available)
  let migrated = typeof structuredClone === 'function' ? structuredClone(document) : JSON.parse(JSON.stringify(document))
  for (const step of plan) {
    if (typeof step.migrate !== 'function') {
      throw new StorageCorruptionError(`Migration ${step.from}->${step.to} has no migrate function`)
    }
    migrated = step.migrate(migrated) ?? migrated
    migrated.schemaVersion = step.to
  }
  return migrated
}
