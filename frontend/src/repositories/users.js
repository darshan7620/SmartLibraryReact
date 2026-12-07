import { createRepository } from './base.js'
import {
  assertUniqueField,
  nowTimestamp,
  sameText,
  trimOrNull,
  trimRequired,
} from './helpers.js'
import { ROLES } from '../lib/enums.js'
import { ResourceInUseError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    fullName: trimRequired(data.fullName),
    email: trimRequired(data.email),
    phoneNumber: trimOrNull(data.phoneNumber),
    role: data.role,
    active: data.active === undefined ? true : Boolean(data.active),
    createdAt: trimOrNull(data.createdAt) ?? nowTimestamp(),
    // Password fields are always present on a stored user. There is deliberately
    // no plaintext `password` field in the document.
    passwordHash: data.passwordHash,
    passwordSalt: data.passwordSalt,
    passwordIterations: data.passwordIterations,
  }
}

function validate(db, user) {
  const validator = new Validator(user, 'user')
  validator
    .requiredString('fullName', { max: 120 })
    .requiredEmail('email', { max: 180 })
    .requiredEnum('role', ROLES)
    .requiredBoolean('active')
    .optionalString('phoneNumber', { max: 30 })
    .requiredDateTime('createdAt')
    .requiredString('passwordHash')
    .requiredString('passwordSalt')
    .requiredInteger('passwordIterations', { min: 1 })
    .throwIfInvalid()

  assertUniqueField(
    db,
    'users',
    'email',
    user.email,
    `User with email '${user.email}' already exists`,
    { exceptId: user.id },
  )
}

function beforeRemove(db, user) {
  const references = []
  if (db.loans.some((loan) => loan.userId === user.id)) {
    references.push('loans')
  }
  if (db.reservations.some((reservation) => reservation.userId === user.id)) {
    references.push('reservations')
  }
  if (
    db.bookRequests.some(
      (request) => request.userId === user.id || request.decidedById === user.id,
    )
  ) {
    references.push('book requests')
  }
  if (references.length > 0) {
    throw new ResourceInUseError(
      `User ${user.id} cannot be deleted because ${references.join(', ')} reference it`,
    )
  }
}

export const usersRepository = {
  ...createRepository({
    key: 'users',
    counter: 'user',
    entity: 'User',
    normalize,
    validate,
    beforeRemove,
  }),

  findByEmail(db, email) {
    const key = trimOrNull(email)
    if (key === null) {
      return null
    }
    return db.users.find((user) => sameText(user.email, key)) ?? null
  },

  existsByEmail(db, email, { exceptId = null } = {}) {
    const found = this.findByEmail(db, email)
    return found !== null && found.id !== exceptId
  },

  countByRole(db, role) {
    return db.users.filter((user) => user.role === role).length
  },

  findByRole(db, role) {
    return db.users.filter((user) => user.role === role)
  },

  search(db, { term, role } = {}) {
    const needle = trimOrNull(term)?.toLowerCase() ?? null
    return db.users.filter((user) => {
      if (role && user.role !== role) {
        return false
      }
      if (needle === null) {
        return true
      }
      return (
        user.fullName.toLowerCase().includes(needle) ||
        user.email.toLowerCase().includes(needle)
      )
    })
  },
}
