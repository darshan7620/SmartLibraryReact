import { readDb } from '../storage/db.js'
import { getSession } from '../storage/session.js'
import {
  ForbiddenError,
  StorageCorruptionError,
  UnauthorizedError,
} from '../lib/errors.js'

/**
 * Shared guards for the local catalogue services.
 *
 * The old backend enforced access in the security filter chain. The local
 * equivalent reads the Phase 4 session and throws the same status codes so the
 * existing pages and `getErrorMessage`/`getFieldErrors` keep behaving the same.
 * These checks are a usability layer, not a security boundary.
 */

const STAFF_ROLES = ['LIBRARIAN', 'ADMIN']

export function requireDatabase() {
  const db = readDb()
  if (db === null) {
    throw new StorageCorruptionError('The library database has not been initialized')
  }
  return db
}

export function requireSession() {
  const session = getSession()
  if (!session?.user) {
    throw new UnauthorizedError('Authentication required')
  }
  return session
}

export function requireStaff() {
  const session = requireSession()
  if (!STAFF_ROLES.includes(session.user.role)) {
    throw new ForbiddenError('Access denied')
  }
  return session
}
