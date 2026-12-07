import { beforeEach, describe, expect, it } from 'vitest'
import {
  ConflictError,
  DuplicateResourceError,
  ForbiddenError,
  InvalidReferenceError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { addHours, toLocalDateTime } from '../lib/clock.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as reservationService from './reservationService.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

function signIn(role = 'LIBRARIAN') {
  const id = role === 'ADMIN' ? 15 : role === 'LIBRARIAN' ? 1 : 3
  saveSession({
    token: 'test-token',
    user: {
      id,
      fullName: `Test ${role}`,
      email: `test.${role.toLowerCase()}@example.com`,
      role,
      active: true,
    },
  })
}

function firstBookId() {
  return readDb().books[0].id
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('reservationService create', () => {
  it('requires auth and creates WAITING reservation with queue position and 48h hold', async () => {
    await expect(reservationService.createReservation({ bookId: 1 })).rejects.toBeInstanceOf(
      UnauthorizedError,
    )
    signIn('MEMBER')
    const bookId = firstBookId()
    // ensure no active reservation exists for member/book
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })

    const created = await reservationService.createReservation({ bookId })
    expect(created).toMatchObject({
      userId: 3,
      bookId,
      status: 'WAITING',
      effectiveStatus: 'WAITING',
    })
    expect(created.queuePosition).toEqual(expect.any(Number))
    expect(created.queuePosition).toBeGreaterThanOrEqual(1)
    expect(created.expiresAt).toBeTruthy()

    const stored = readDb().reservations.find((r) => r.id === created.id)
    expect(stored.status).toBe('WAITING')
  })

  it('enforces one active reservation per member/book', async () => {
    signIn('MEMBER')
    const bookId = firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })
    await reservationService.createReservation({ bookId })
    await expect(reservationService.createReservation({ bookId })).rejects.toMatchObject({
      status: 409,
      message: `You already have an active reservation for book ${bookId}`,
    })
  })

  it('assigns queue position as max active + 1 and ignores expired', async () => {
    signIn('MEMBER')
    const bookId = firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter((r) => !(r.userId === 3 && r.bookId === bookId))
      // active with position 5
      draft.reservations.push({
        id: 900001,
        version: 0,
        userId: 4,
        bookId,
        reservationDate: toLocalDateTime(new Date()),
        status: 'WAITING',
        queuePosition: 5,
        expiresAt: toLocalDateTime(addHours(new Date(), 10)),
      })
      // expired but high position should be ignored
      draft.reservations.push({
        id: 900002,
        version: 0,
        userId: 5,
        bookId,
        reservationDate: toLocalDateTime(new Date()),
        status: 'WAITING',
        queuePosition: 99,
        expiresAt: '2000-01-01T00:00:00.000',
      })
      draft.counters.reservation = Math.max(draft.counters.reservation ?? 0, 900002)
    })

    const created = await reservationService.createReservation({ bookId })
    expect(created.queuePosition).toBe(6)
  })

  it('rejects missing book', async () => {
    signIn('MEMBER')
    await expect(reservationService.createReservation({ bookId: 999999 })).rejects.toMatchObject({
      status: 400,
      message: 'Book not found with id 999999',
    })
  })
})

describe('reservationService reads and transitions', () => {
  it('lists mine and enforces ownership on get', async () => {
    signIn('MEMBER')
    const db = readDb()
    const own = db.reservations.find((r) => r.userId === 3)
    const other = db.reservations.find((r) => r.userId !== 3)
    if (own) {
      await expect(reservationService.getReservation(own.id)).resolves.toMatchObject({ id: own.id })
    }
    if (other) {
      await expect(reservationService.getReservation(other.id)).rejects.toBeInstanceOf(NotFoundError)
    }
    const mine = await reservationService.listMyReservations({ size: 100 })
    expect(mine.content.every((r) => r.userId === 3)).toBe(true)
  })

  it('staff can list/filter, mark ready, fulfill, and cancel with valid transitions', async () => {
    signIn('MEMBER')
    const bookId = firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })
    const created = await reservationService.createReservation({ bookId })

    signIn('LIBRARIAN')
    const list = await reservationService.listReservations({ status: 'WAITING', size: 100 })
    expect(list.content.some((r) => r.id === created.id)).toBe(true)

    const ready = await reservationService.markReservationReady(created.id)
    expect(ready.status).toBe('READY_FOR_PICKUP')
    expect(ready.effectiveStatus).toBe('READY_FOR_PICKUP')
    expect(ready.expiresAt).toBeTruthy()

    const fulfilled = await reservationService.fulfillReservation(created.id)
    expect(fulfilled.status).toBe('FULFILLED')

    await expect(reservationService.fulfillReservation(created.id)).rejects.toBeInstanceOf(ConflictError)
  })

  it('cancel works for owner and rejects expired/terminal', async () => {
    signIn('MEMBER')
    const bookId = readDb().books[1]?.id ?? firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })
    const created = await reservationService.createReservation({ bookId })
    const cancelled = await reservationService.cancelReservation(created.id)
    expect(cancelled.status).toBe('CANCELLED')

    await expect(reservationService.cancelReservation(created.id)).rejects.toMatchObject({
      status: 409,
    })
  })

  it('computes EXPIRED effectiveStatus from hold window without mutating stored status', async () => {
    signIn('MEMBER')
    const bookId = readDb().books[2]?.id ?? firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })
    const created = await reservationService.createReservation({ bookId })
    mutate((draft) => {
      const r = draft.reservations.find((x) => x.id === created.id)
      r.expiresAt = '2000-01-01T00:00:00.000'
    })

    const fetched = await reservationService.getReservation(created.id)
    expect(fetched.status).toBe('WAITING')
    expect(fetched.effectiveStatus).toBe('EXPIRED')

    // expired cannot be cancelled
    await expect(reservationService.cancelReservation(created.id)).rejects.toMatchObject({
      status: 409,
    })
    // stored status still WAITING
    expect(readDb().reservations.find((r) => r.id === created.id).status).toBe('WAITING')
  })

  it('ready/fulfill require staff', async () => {
    signIn('MEMBER')
    const bookId = readDb().books[3]?.id ?? firstBookId()
    mutate((draft) => {
      draft.reservations = draft.reservations.filter(
        (r) => !(r.userId === 3 && r.bookId === bookId && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
      )
    })
    const created = await reservationService.createReservation({ bookId })
    await expect(reservationService.markReservationReady(created.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(reservationService.fulfillReservation(created.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })

  it('rejects invalid status filter', async () => {
    signIn('LIBRARIAN')
    await expect(reservationService.listReservations({ status: 'NOPE' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })
})
