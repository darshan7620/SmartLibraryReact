import { mutate } from '../storage/db.js'
import { usersRepository } from '../repositories/users.js'
import { loansRepository } from '../repositories/loans.js'
import { reservationsRepository } from '../repositories/reservations.js'
import { bookRequestsRepository } from '../repositories/bookRequests.js'
import { hashPassword } from '../lib/password.js'
import { toUserResponse } from './authService.js'
import {
  DuplicateResourceError,
  ForbiddenError,
  NotFoundError,
  ResourceInUseError,
  ValidationError,
} from '../lib/errors.js'
import { Validator } from '../lib/validation.js'
import { paginate } from '../lib/pagination.js'
import { ROLES } from '../lib/enums.js'
import { requireDatabase, requireStaff } from './support.js'

/**
 * Local user-management service.
 *
 * Mirrors the old `UserService`: staff-only directory access, role/search
 * filtering, privileged-account restrictions, duplicate-email checks, and the
 * loan/reservation/request delete guards. Passwords are hashed with the same
 * PBKDF2 utilities the Phase 4 auth service uses; the plaintext and the stored
 * hash are never exposed in a response.
 *
 * Base access is STAFF (LIBRARIAN or ADMIN). A write that touches an existing or
 * requested privileged account (LIBRARIAN/ADMIN) additionally requires ADMIN,
 * exactly like the backend's `requirePrivilege`.
 */

const PRIVILEGED_ERROR = 'Only administrators can manage privileged accounts'

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeSearch(params) {
  const term = params?.search ?? params?.term
  return typeof term === 'string' ? term.trim() : ''
}

function normalizeRoleFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const role = String(value).trim()
  if (!ROLES.includes(role)) {
    throw new ValidationError("Invalid value for parameter 'role'", { field: 'role' })
  }
  return role
}

function normalizeOptionalBoolean(value, field) {
  if (value === undefined || value === null) {
    return null
  }
  if (typeof value !== 'boolean') {
    throw new ValidationError('Validation failed', {
      validationErrors: [{ field, message: `${field} must be true or false` }],
    })
  }
  return value
}

/**
 * Enforce the backend's privileged-account rule. Members may be managed by any
 * staff member; touching a librarian or administrator requires an administrator.
 */
function requirePrivilege(session, currentRole, targetRole) {
  const touchesPrivileged =
    (currentRole !== null && currentRole !== undefined && currentRole !== 'MEMBER') ||
    (targetRole !== null && targetRole !== undefined && targetRole !== 'MEMBER')
  if (touchesPrivileged && session.user.role !== 'ADMIN') {
    throw new ForbiddenError(PRIVILEGED_ERROR)
  }
}

function validateCreate(payload) {
  const candidate = {
    fullName: payload?.fullName,
    email: payload?.email,
    password: payload?.password,
    phoneNumber: payload?.phoneNumber,
    role: payload?.role,
    active: payload?.active,
  }
  const validator = new Validator(candidate, 'user')
  validator
    .requiredString('fullName', { max: 120 })
    .requiredEmail('email', { max: 180 })
    .requiredString('password', { min: 8, max: 100 })
    .optionalString('phoneNumber', { max: 30 })
    .requiredEnum('role', ROLES)
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function validateUpdate(payload) {
  const candidate = {
    fullName: payload?.fullName,
    email: payload?.email,
    phoneNumber: payload?.phoneNumber,
    role: payload?.role,
  }
  const validator = new Validator(candidate, 'user')
  validator
    .requiredString('fullName', { max: 120 })
    .requiredEmail('email', { max: 180 })
    .optionalString('phoneNumber', { max: 30 })
    .requiredEnum('role', ROLES)
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function assertEmailAvailable(db, email, exceptId = null) {
  const existing = usersRepository.findByEmail(db, email)
  if (existing && existing.id !== exceptId) {
    throw new DuplicateResourceError(`User with email '${email}' already exists`)
  }
}

function requireUser(db, id) {
  const user = usersRepository.findById(db, id)
  if (!user) {
    throw new NotFoundError(`User not found with id ${id}`)
  }
  return user
}

/** Staff-only directory listing with optional role and name/email search. */
export async function listUsers(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const role = normalizeRoleFilter(params.role)
  const term = normalizeSearch(params)
  const matches = usersRepository.search(db, { term, role })
  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map(toUserResponse),
  }
}

export async function getUser(id) {
  requireStaff()
  const db = requireDatabase()
  return toUserResponse(requireUser(db, id))
}

export async function createUser(payload = {}) {
  const session = requireStaff()
  const candidate = validateCreate(payload)
  const active =
    normalizeOptionalBoolean(candidate.active, 'active') ??
    true
  requirePrivilege(session, null, candidate.role)

  const email = normalizeEmail(candidate.email)
  // Hash before the mutation so the write itself stays synchronous/atomic.
  const passwordFields = await hashPassword(candidate.password)

  let created = null
  mutate((draft) => {
    // Re-check inside the mutation in case another tab created the account while
    // the async password hash was running.
    assertEmailAvailable(draft, email)
    created = usersRepository.insert(draft, {
      fullName: candidate.fullName,
      email,
      phoneNumber: candidate.phoneNumber,
      role: candidate.role,
      active,
      ...passwordFields,
    })
  })

  return toUserResponse(created)
}

export async function updateUser(id, payload = {}) {
  const session = requireStaff()
  const candidate = validateUpdate(payload)
  const active = normalizeOptionalBoolean(payload?.active, 'active')

  return mutate((draft) => {
    const existing = requireUser(draft, id)
    requirePrivilege(session, existing.role, candidate.role)

    const email = normalizeEmail(candidate.email)
    assertEmailAvailable(draft, email, existing.id)

    const patch = {
      fullName: candidate.fullName,
      email,
      phoneNumber: candidate.phoneNumber,
      role: candidate.role,
    }
    // The backend only changes `active` when the field is supplied; the stored
    // password fields are never part of an update.
    if (active !== null) {
      patch.active = active
    }

    const updated = usersRepository.update(draft, existing.id, patch)
    return toUserResponse(updated)
  })
}

export async function deleteUser(id) {
  const session = requireStaff()

  return mutate((draft) => {
    const user = requireUser(draft, id)
    requirePrivilege(session, user.role, null)

    if (loansRepository.existsByUserId(draft, user.id)) {
      throw new ResourceInUseError(
        `User ${user.id} cannot be deleted because loans reference it`,
      )
    }
    if (reservationsRepository.existsByUserId(draft, user.id)) {
      throw new ResourceInUseError(
        `User ${user.id} cannot be deleted because reservations reference it`,
      )
    }
    if (
      bookRequestsRepository.existsByUserId(draft, user.id) ||
      draft.bookRequests.some((request) => request.decidedById === user.id)
    ) {
      throw new ResourceInUseError(
        `User ${user.id} cannot be deleted because book requests reference it`,
      )
    }

    usersRepository.remove(draft, user.id)
  })
}
