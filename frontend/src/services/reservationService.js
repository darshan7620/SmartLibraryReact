import { mutate } from '../storage/db.js'
import { reservationsRepository } from '../repositories/reservations.js'
import { booksRepository } from '../repositories/books.js'
import { usersRepository } from '../repositories/users.js'
import {
  ConflictError,
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ValidationError,
} from '../lib/errors.js'
import { RESERVATION_STATUSES } from '../lib/enums.js'
import { Validator } from '../lib/validation.js'
import { paginate } from '../lib/pagination.js'
import { addHours, isAfterDateTime, toLocalDateTime } from '../lib/clock.js'
import { nowTimestamp } from '../repositories/helpers.js'
import { requireDatabase, requireSession, requireStaff } from './support.js'

/**
 * Local reservation service.
 *
 * Mirrors the old `ReservationService`:
 * - Members create a reservation for a book (WAITING) with queue position
 *   max(active queue position) + 1 and a 48-hour hold window.
 * - A member may have only one active (non-expired WAITING/READY_FOR_PICKUP)
 *   reservation per book.
 * - Expiry is evaluated dynamically from expiresAt (effectiveStatus) without a
 *   background job; stored status is not mutated on read.
 * - cancel: owner or staff, only WAITING/READY_FOR_PICKUP (effective) -> CANCELLED.
 * - ready: staff only, WAITING (effective) -> READY_FOR_PICKUP and resets hold.
 * - fulfill: staff only, WAITING/READY_FOR_PICKUP (effective) -> FULFILLED.
 * - Member reads are ownership-scoped; non-owners get 404.
 */

export const HOLD_DURATION_HOURS = 48
const ACTIVE_STATUSES = ['WAITING', 'READY_FOR_PICKUP']

function normalizeStatusFilter(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }
  const status = String(value).trim()
  if (!RESERVATION_STATUSES.includes(status)) {
    throw new ValidationError("Invalid value for parameter 'status'", { field: 'status' })
  }
  return status
}

function validateCreatePayload(payload) {
  const rawBookId = payload?.bookId
  const candidate = {
    bookId:
      rawBookId === undefined || rawBookId === null || rawBookId === ''
        ? rawBookId
        : Number.isInteger(Number(rawBookId))
          ? Number(rawBookId)
          : rawBookId,
  }
  const validator = new Validator(candidate, 'reservation')
  if (candidate.bookId === undefined || candidate.bookId === null) {
    validator.addError('bookId', 'bookId is required')
  } else if (!Number.isInteger(candidate.bookId)) {
    validator.addError('bookId', 'bookId must be an integer')
  }
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', { validationErrors: validator.errors })
  }
  return candidate
}

export function effectiveReservationStatus(reservation, now = toLocalDateTime(new Date())) {
  const status = reservation.status
  const holdable = status === 'WAITING' || status === 'READY_FOR_PICKUP'
  if (holdable && reservation.expiresAt && isAfterDateTime(now, reservation.expiresAt)) {
    return 'EXPIRED'
  }
  return status
}

export function toReservationResponse(reservation, db, now = toLocalDateTime(new Date())) {
  const user = usersRepository.findById(db, reservation.userId)
  const book = booksRepository.findById(db, reservation.bookId)
  const effective = effectiveReservationStatus(reservation, now)

  return {
    id: reservation.id,
    userId: user?.id ?? reservation.userId ?? null,
    userFullName: user?.fullName ?? null,
    bookId: book?.id ?? reservation.bookId ?? null,
    bookTitle: book?.title ?? null,
    reservationDate: reservation.reservationDate,
    status: reservation.status,
    effectiveStatus: effective,
    queuePosition: reservation.queuePosition ?? null,
    expiresAt: reservation.expiresAt ?? null,
    version: reservation.version,
  }
}

function requireReservation(db, id) {
  const reservation = reservationsRepository.findById(db, id)
  if (!reservation) {
    throw new NotFoundError(`Reservation not found with id ${id}`)
  }
  return reservation
}

function requireVisible(reservation, session) {
  if (session.user.role === 'MEMBER' && reservation.userId !== session.user.id) {
    throw new NotFoundError(`Reservation not found with id ${reservation.id}`)
  }
}

function isActiveReservation(reservation, now) {
  if (!ACTIVE_STATUSES.includes(reservation.status)) {
    return false
  }
  // expiresAt null is treated as active (mirrors backend null check) though we always set it.
  return reservation.expiresAt === null || isAfterDateTime(reservation.expiresAt, now)
}

function countActiveForUserBook(db, userId, bookId, now) {
  return db.reservations.filter(
    (reservation) =>
      reservation.userId === userId &&
      reservation.bookId === bookId &&
      isActiveReservation(reservation, now),
  ).length
}

function maxQueuePositionForBook(db, bookId, now) {
  const positions = db.reservations
    .filter(
      (reservation) => reservation.bookId === bookId && isActiveReservation(reservation, now),
    )
    .map((reservation) => reservation.queuePosition)
    .filter((position) => Number.isInteger(position))
  return positions.length === 0 ? null : Math.max(...positions)
}

/** POST /reservations - authenticated member (taken from session). */
export async function createReservation(payload = {}) {
  const session = requireSession()
  const candidate = validateCreatePayload(payload)

  return mutate((draft) => {
    const user = usersRepository.findById(draft, session.user.id)
    if (!user) {
      throw new NotFoundError(`User not found with id ${session.user.id}`)
    }

    const book = booksRepository.findById(draft, candidate.bookId)
    if (!book) {
      throw new InvalidReferenceError(`Book not found with id ${candidate.bookId}`)
    }

    const now = nowTimestamp()
    if (countActiveForUserBook(draft, user.id, book.id, now) > 0) {
      throw new DuplicateResourceError(
        `You already have an active reservation for book ${book.id}`,
      )
    }

    const max = maxQueuePositionForBook(draft, book.id, now)
    const nextPosition = (max === null ? 0 : max) + 1

    const created = reservationsRepository.insert(draft, {
      userId: user.id,
      bookId: book.id,
      reservationDate: now,
      status: 'WAITING',
      queuePosition: nextPosition,
      expiresAt: toLocalDateTime(addHours(now, HOLD_DURATION_HOURS)),
    })

    return toReservationResponse(created, draft, now)
  })
}

/** GET /reservations/mine - the authenticated member's own reservations. */
export async function listMyReservations(params = {}) {
  const session = requireSession()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)
  const now = toLocalDateTime(new Date())

  const matches = db.reservations.filter(
    (reservation) =>
      reservation.userId === session.user.id && (status === null || reservation.status === status),
  )

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((reservation) => toReservationResponse(reservation, db, now)),
  }
}

/** GET /reservations - staff-only listing with optional stored-status filter. */
export async function listReservations(params = {}) {
  requireStaff()
  const db = requireDatabase()
  const status = normalizeStatusFilter(params.status)
  const now = toLocalDateTime(new Date())

  const matches = status === null
    ? db.reservations
    : db.reservations.filter((reservation) => reservation.status === status)

  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((reservation) => toReservationResponse(reservation, db, now)),
  }
}

/** GET /reservations/{id} - members only see their own; staff see any. */
export async function getReservation(id) {
  const session = requireSession()
  const db = requireDatabase()
  const reservation = requireReservation(db, id)
  requireVisible(reservation, session)
  return toReservationResponse(reservation, db, toLocalDateTime(new Date()))
}

/** POST /reservations/{id}/cancel - owner or staff, active effective status only. */
export async function cancelReservation(id) {
  const session = requireSession()
  return mutate((draft) => {
    const reservation = requireReservation(draft, id)
    requireVisible(reservation, session)
    const now = nowTimestamp()
    const effective = effectiveReservationStatus(reservation, now)
    if (effective !== 'WAITING' && effective !== 'READY_FOR_PICKUP') {
      throw new ConflictError(`Reservation ${id} cannot be cancelled from status ${effective}`)
    }
    const updated = reservationsRepository.update(draft, reservation.id, {
      status: 'CANCELLED',
    })
    return toReservationResponse(updated, draft, now)
  })
}

/** POST /reservations/{id}/ready - staff only, WAITING -> READY_FOR_PICKUP. */
export async function markReservationReady(id) {
  requireStaff()
  return mutate((draft) => {
    const reservation = requireReservation(draft, id)
    const now = nowTimestamp()
    const effective = effectiveReservationStatus(reservation, now)
    if (effective !== 'WAITING') {
      throw new ConflictError(
        `Reservation ${id} cannot be marked ready from status ${effective}`,
      )
    }
    const updated = reservationsRepository.update(draft, reservation.id, {
      status: 'READY_FOR_PICKUP',
      expiresAt: toLocalDateTime(addHours(now, HOLD_DURATION_HOURS)),
    })
    return toReservationResponse(updated, draft, now)
  })
}

/** POST /reservations/{id}/fulfill - staff only, active effective status only. */
export async function fulfillReservation(id) {
  requireStaff()
  return mutate((draft) => {
    const reservation = requireReservation(draft, id)
    const now = nowTimestamp()
    const effective = effectiveReservationStatus(reservation, now)
    if (effective !== 'WAITING' && effective !== 'READY_FOR_PICKUP') {
      throw new ConflictError(`Reservation ${id} cannot be fulfilled from status ${effective}`)
    }
    const updated = reservationsRepository.update(draft, reservation.id, {
      status: 'FULFILLED',
    })
    return toReservationResponse(updated, draft, now)
  })
}

