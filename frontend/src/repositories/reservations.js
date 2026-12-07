import { createRepository } from './base.js'
import {
  normalizeId,
  nowTimestamp,
  requireReference,
  trimOrNull,
} from './helpers.js'
import {
  ACTIVE_RESERVATION_STATUSES,
  RESERVATION_STATUSES,
} from '../lib/enums.js'
import { isAfterDateTime } from '../lib/clock.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    userId: normalizeId(data.userId),
    bookId: normalizeId(data.bookId),
    reservationDate: trimOrNull(data.reservationDate),
    status: data.status ?? 'WAITING',
    queuePosition:
      data.queuePosition === undefined || data.queuePosition === null || data.queuePosition === ''
        ? null
        : Number(data.queuePosition),
    expiresAt: trimOrNull(data.expiresAt),
  }
}

function validate(db, reservation) {
  const validator = new Validator(reservation, 'reservation')
  validator
    .requiredId('userId')
    .requiredId('bookId')
    .requiredDateTime('reservationDate')
    .requiredEnum('status', RESERVATION_STATUSES)
    .requiredInteger('queuePosition', { min: 1 })
    .optionalDateTime('expiresAt')
    .throwIfInvalid()

  requireReference(db, 'users', reservation.userId, 'User')
  requireReference(db, 'books', reservation.bookId, 'Book')
}

function isEffectiveActive(reservation, statuses, now) {
  if (!statuses.includes(reservation.status)) {
    return false
  }
  return reservation.expiresAt === null || isAfterDateTime(reservation.expiresAt, now)
}

export const reservationsRepository = {
  ...createRepository({
    key: 'reservations',
    counter: 'reservation',
    entity: 'Reservation',
    normalize,
    validate,
  }),

  findByUserId(db, userId) {
    const id = Number(userId)
    return db.reservations.filter((reservation) => reservation.userId === id)
  },

  findByBookId(db, bookId) {
    const id = Number(bookId)
    return db.reservations.filter((reservation) => reservation.bookId === id)
  },

  findByStatus(db, status) {
    return db.reservations.filter((reservation) => reservation.status === status)
  },

  findByBookIdAndStatus(db, bookId, status) {
    const id = Number(bookId)
    return db.reservations.filter(
      (reservation) => reservation.bookId === id && reservation.status === status,
    )
  },

  existsByUserId(db, userId) {
    return this.findByUserId(db, userId).length > 0
  },

  existsActiveByUserAndBook(
    db,
    userId,
    bookId,
    { statuses = ACTIVE_RESERVATION_STATUSES, now = nowTimestamp() } = {},
  ) {
    const numericUserId = Number(userId)
    const numericBookId = Number(bookId)
    return db.reservations.some(
      (reservation) =>
        reservation.userId === numericUserId &&
        reservation.bookId === numericBookId &&
        isEffectiveActive(reservation, statuses, now),
    )
  },

  maxQueuePosition(
    db,
    bookId,
    { statuses = ACTIVE_RESERVATION_STATUSES, now = nowTimestamp() } = {},
  ) {
    const id = Number(bookId)
    const positions = db.reservations
      .filter(
        (reservation) =>
          reservation.bookId === id && isEffectiveActive(reservation, statuses, now),
      )
      .map((reservation) => reservation.queuePosition)
      .filter((position) => Number.isInteger(position))
    return positions.length === 0 ? null : Math.max(...positions)
  },
}
