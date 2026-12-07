import { readDb, mutate } from '../storage/db.js'
import { createSession, getSession, SESSION_DURATION_MS } from '../storage/session.js'
import { usersRepository } from '../repositories/users.js'
import { hashPassword, verifyPassword } from '../lib/password.js'
import {
  DuplicateResourceError,
  ForbiddenError,
  InvalidReferenceError,
  StorageCorruptionError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { Validator } from '../lib/validation.js'
import { ROLES } from '../lib/enums.js'
import { toLocalDateTime } from '../lib/clock.js'

/**
 * Local authentication service.
 *
 * Registration, login, current-user lookup, and session creation run entirely in
 * the browser against the Phase 3 Local Storage repositories. Passwords are
 * verified with the existing PBKDF2 utilities and stored hashes; no plaintext
 * password, backend call, or JWT is involved.
 *
 * This mirrors the old backend behavior:
 * - public registration always creates an active MEMBER;
 * - duplicate emails are a 409 conflict;
 * - bad credentials and inactive accounts return the same generic 401;
 * - an optional `expectedRole` rejects an unknown role with 400 and a mismatch
 *   with a 403 that names the correct portal.
 *
 * Important: browser-side authentication and role checks are not a security
 * boundary. Anyone with developer-tools access can read or modify Local Storage.
 * The checks keep the demo coherent and prevent accidental navigation only.
 */

const INVALID_CREDENTIALS = 'Invalid email or password'
const SESSION_EXPIRED = 'Your session has expired. Please sign in again.'

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function trimOptional(value) {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/** Strip password fields so only the safe profile reaches the UI/session. */
export function toUserResponse(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber ?? null,
    role: user.role,
    active: Boolean(user.active),
    createdAt: user.createdAt,
    version: user.version,
  }
}

function validateRegister(payload) {
  const validator = new Validator(
    {
      fullName: payload?.fullName,
      email: payload?.email,
      password: payload?.password,
      phoneNumber: payload?.phoneNumber,
    },
    'registration',
  )
  validator
    .requiredString('fullName', { max: 120 })
    .requiredEmail('email', { max: 180 })
    .requiredString('password', { min: 8, max: 100 })
    .optionalString('phoneNumber', { max: 30 })
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
}

function validateLogin(payload) {
  const validator = new Validator(
    { email: payload?.email, password: payload?.password },
    'login',
  )
  validator
    .requiredEmail('email', { max: 180 })
    .requiredString('password')
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
}

function normalizeExpectedRole(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const normalized = String(value).trim().toUpperCase()
  if (!ROLES.includes(normalized)) {
    throw new InvalidReferenceError(`Unknown sign-in role '${value}'`, {
      field: 'expectedRole',
    })
  }
  return normalized
}

function requireDatabase() {
  const db = readDb()
  if (db === null) {
    throw new StorageCorruptionError('The library database has not been initialized')
  }
  return db
}

/**
 * Register a new member. The role is always MEMBER regardless of any supplied
 * field, and the account is active immediately. Registration does not sign the
 * user in, matching the existing UI flow.
 */
export async function register(payload = {}) {
  validateRegister(payload)

  const email = normalizeEmail(payload.email)
  const db = requireDatabase()
  if (usersRepository.findByEmail(db, email)) {
    throw new DuplicateResourceError(`An account with email '${email}' already exists`)
  }

  const passwordFields = await hashPassword(payload.password)

  let created = null
  mutate((draft) => {
    // Re-check inside the mutation in case another tab created the account while
    // the async password hash was running.
    if (usersRepository.findByEmail(draft, email)) {
      throw new DuplicateResourceError(`An account with email '${email}' already exists`)
    }
    created = usersRepository.insert(draft, {
      fullName: String(payload.fullName).trim(),
      email,
      phoneNumber: trimOptional(payload.phoneNumber),
      role: 'MEMBER',
      active: true,
      createdAt: toLocalDateTime(new Date()),
      ...passwordFields,
    })
  })

  return toUserResponse(created)
}

/**
 * Authenticate credentials and create a local session descriptor.
 *
 * The returned shape stays compatible with the old auth response:
 * `{ token, tokenType, expiresIn, user }`, plus `issuedAt`/`expiresAt` so the
 * caller can persist the exact session lifetime.
 */
export async function login(credentials = {}) {
  validateLogin(credentials)

  const email = normalizeEmail(credentials.email)
  const expectedRole = normalizeExpectedRole(credentials.expectedRole)
  const db = requireDatabase()
  const user = usersRepository.findByEmail(db, email)

  const passwordMatches = user ? await verifyPassword(credentials.password, user) : false
  if (!user || !passwordMatches || !user.active) {
    throw new UnauthorizedError(INVALID_CREDENTIALS)
  }

  if (expectedRole && user.role !== expectedRole) {
    throw new ForbiddenError(
      `This sign-in page only accepts ${expectedRole} accounts. ` +
        `Your account is registered as ${user.role} - please use the ` +
        `${user.role} sign-in page.`,
    )
  }

  const safeUser = toUserResponse(user)
  const session = createSession(safeUser)
  return {
    token: session.token,
    tokenType: 'Bearer',
    expiresIn: SESSION_DURATION_MS,
    user: safeUser,
    issuedAt: session.issuedAt,
    expiresAt: session.expiresAt,
  }
}

/**
 * Return the safe profile for the current session, re-reading the user from the
 * data document so a deleted or deactivated account cannot keep a session.
 */
export async function me() {
  const session = getSession()
  if (!session) {
    throw new UnauthorizedError(SESSION_EXPIRED)
  }

  const db = readDb()
  const user = db ? usersRepository.findById(db, session.user?.id) : null
  if (!user || !user.active) {
    throw new UnauthorizedError(SESSION_EXPIRED)
  }

  return toUserResponse(user)
}

/** Exposed for tests and future callers; logout itself only clears the session. */
export function currentSession() {
  return getSession()
}
