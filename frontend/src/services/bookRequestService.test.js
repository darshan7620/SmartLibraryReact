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
import { addDays, toDateOnly } from '../lib/clock.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as bookRequestService from './bookRequestService.js'
import { DEFAULT_LOAN_DURATION_DAYS } from './loanService.js'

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

function today() {
  return toDateOnly(new Date())
}

function defaultDueDate() {
  return toDateOnly(addDays(today(), DEFAULT_LOAN_DURATION_DAYS))
}

function availableCopyForBook(bookId) {
  return readDb().bookCopies.find(
    (copy) => copy.bookId === bookId && copy.status === 'AVAILABLE',
  )
}

function pendingWithAvailableCopy() {
  const db = readDb()
  return db.bookRequests.find(
    (request) =>
      request.status === 'PENDING' &&
      db.bookCopies.some(
        (copy) => copy.bookId === request.bookId && copy.status === 'AVAILABLE',
      ),
  )
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('bookRequestService permissions', () => {
  it('requires an authenticated session for create, own list, and details', async () => {
    await expect(bookRequestService.createBookRequest({ bookId: 1 })).rejects.toBeInstanceOf(
      UnauthorizedError,
    )
    await expect(bookRequestService.listMyBookRequests()).rejects.toBeInstanceOf(
      UnauthorizedError,
    )
    await expect(bookRequestService.getBookRequest(1)).rejects.toBeInstanceOf(
      UnauthorizedError,
    )
  })

  it('blocks members from the staff list and decisions', async () => {
    signIn('MEMBER')
    await expect(bookRequestService.listBookRequests()).rejects.toBeInstanceOf(ForbiddenError)

    const db = readDb()
    const own = db.bookRequests.find((request) => request.userId === 3)
    await expect(bookRequestService.approveBookRequest(own.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      bookRequestService.rejectBookRequest(own.id, { note: 'no' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('bookRequestService creation', () => {
  it('creates a PENDING request for the authenticated user', async () => {
    signIn('MEMBER')
    const db = readDb()
    const user = db.users.find((candidate) => candidate.id === 3)
    const book = db.books.find(
      (candidate) =>
        !db.bookRequests.some(
          (request) =>
            request.userId === 3 &&
            request.bookId === candidate.id &&
            request.status === 'PENDING',
        ),
    )

    const created = await bookRequestService.createBookRequest({ bookId: book.id })

    expect(created).toMatchObject({
      userId: 3,
      userFullName: user.fullName,
      bookId: book.id,
      bookTitle: book.title,
      bookIsbn: book.isbn,
      status: 'PENDING',
      decidedAt: null,
      decidedById: null,
      decidedByName: null,
      decisionNote: null,
      loanId: null,
      loanDueDate: null,
      loanStatus: null,
      version: 0,
    })
    expect(typeof created.requestedAt).toBe('string')

    const stored = readDb().bookRequests.find((request) => request.id === created.id)
    expect(stored).toMatchObject({ userId: 3, bookId: book.id, status: 'PENDING' })
  })

  it('rejects a second pending request for the same book', async () => {
    signIn('MEMBER')
    const db = readDb()
    const book = db.books.find(
      (candidate) =>
        !db.bookRequests.some(
          (request) => request.userId === 3 && request.bookId === candidate.id && request.status === 'PENDING',
        ),
    )

    await bookRequestService.createBookRequest({ bookId: book.id })
    await expect(
      bookRequestService.createBookRequest({ bookId: book.id }),
    ).rejects.toMatchObject({
      status: 409,
      message: `You already have a pending request for book ${book.id}`,
    })
  })

  it('rejects missing books and invalid payloads', async () => {
    signIn('MEMBER')
    await expect(
      bookRequestService.createBookRequest({ bookId: 999999 }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Book not found with id 999999',
    })
    await expect(
      bookRequestService.createBookRequest({ bookId: 0 }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Book not found with id 0',
    })
    await expect(bookRequestService.createBookRequest({})).rejects.toBeInstanceOf(
      ValidationError,
    )
  })

  it('rejects requests from an inactive user', async () => {
    signIn('MEMBER')
    mutate((draft) => {
      draft.users.find((user) => user.id === 3).active = false
    })

    await expect(
      bookRequestService.createBookRequest({ bookId: 1 }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'User 3 is inactive and cannot request books',
    })
    expect(readDb().bookRequests.some((request) => request.bookId === 1 && request.userId === 3)).toBe(
      false,
    )
  })
})

describe('bookRequestService reads', () => {
  it('lists only the member own requests with status filter and pagination', async () => {
    signIn('MEMBER')
    const db = readDb()
    const own = db.bookRequests.filter((request) => request.userId === 3)

    const mine = await bookRequestService.listMyBookRequests({ size: 100, sort: 'id,desc' })
    expect(mine.totalElements).toBe(own.length)
    expect(mine.content.every((request) => request.userId === 3)).toBe(true)
    expect(mine.content.map((request) => request.id)).toEqual(
      own.map((request) => request.id).sort((a, b) => b - a),
    )

    const pending = await bookRequestService.listMyBookRequests({ status: 'PENDING', size: 100 })
    expect(pending.content.every((request) => request.status === 'PENDING')).toBe(true)
  })

  it('lets staff list everything and filter by status', async () => {
    signIn('LIBRARIAN')
    const db = readDb()

    const all = await bookRequestService.listBookRequests({ size: 100 })
    expect(all.totalElements).toBe(db.bookRequests.length)
    expect(all.content[0]).not.toHaveProperty('password')

    const pending = await bookRequestService.listBookRequests({ status: 'PENDING', size: 100 })
    expect(pending.totalElements).toBe(
      db.bookRequests.filter((request) => request.status === 'PENDING').length,
    )

    const firstPage = await bookRequestService.listBookRequests({
      page: 0,
      size: 5,
      sort: 'id,desc',
    })
    expect(firstPage.content).toHaveLength(5)
    expect(firstPage.first).toBe(true)
  })

  it('enforces request visibility and validates filters', async () => {
    signIn('MEMBER')
    const db = readDb()
    const own = db.bookRequests.find((request) => request.userId === 3)
    const other = db.bookRequests.find((request) => request.userId !== 3)

    await expect(bookRequestService.getBookRequest(own.id)).resolves.toMatchObject({
      id: own.id,
    })
    await expect(bookRequestService.getBookRequest(other.id)).rejects.toBeInstanceOf(
      NotFoundError,
    )

    signIn('LIBRARIAN')
    await expect(bookRequestService.getBookRequest(other.id)).resolves.toMatchObject({
      id: other.id,
    })
    await expect(bookRequestService.getBookRequest(999999)).rejects.toMatchObject({
      status: 404,
      message: 'Book request not found with id 999999',
    })
    await expect(
      bookRequestService.listBookRequests({ status: 'CANCELLED' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('bookRequestService approval', () => {
  it('approves atomically: request, loan, and copy status all change together', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    expect(request).toBeTruthy()
    const availableBefore = readDb().bookCopies.filter(
      (copy) => copy.bookId === request.bookId && copy.status === 'AVAILABLE',
    )
    const loansBefore = readDb().loans.length

    const approved = await bookRequestService.approveBookRequest(request.id)

    expect(approved).toMatchObject({
      id: request.id,
      status: 'APPROVED',
      decidedById: 1,
      decidedByName: 'Olivia Bennett',
      loanStatus: 'ACTIVE',
      version: request.version + 1,
    })
    expect(approved.loanId).toEqual(expect.any(Number))
    expect(approved.loanDueDate).toBe(defaultDueDate())
    expect(typeof approved.decidedAt).toBe('string')

    const db = readDb()
    const storedRequest = db.bookRequests.find((candidate) => candidate.id === request.id)
    expect(storedRequest).toMatchObject({
      status: 'APPROVED',
      decidedById: 1,
      loanId: approved.loanId,
    })
    expect(db.loans).toHaveLength(loansBefore + 1)

    const loan = db.loans.find((candidate) => candidate.id === approved.loanId)
    expect(loan).toMatchObject({
      userId: request.userId,
      bookCopyId: availableBefore[0].id,
      status: 'ACTIVE',
    })
    expect(db.bookCopies.find((copy) => copy.id === loan.bookCopyId).status).toBe('LOANED')
  })

  it('issues a specifically requested copy when supplied', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    const copy = availableCopyForBook(request.bookId)

    const approved = await bookRequestService.approveBookRequest(request.id, {
      bookCopyId: copy.id,
    })

    const db = readDb()
    const loan = db.loans.find((candidate) => candidate.id === approved.loanId)
    expect(loan.bookCopyId).toBe(copy.id)
    expect(db.bookCopies.find((candidate) => candidate.id === copy.id).status).toBe('LOANED')
  })

  it('rejects approving from a non-pending status', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    await bookRequestService.approveBookRequest(request.id)

    await expect(
      bookRequestService.approveBookRequest(request.id),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book request ${request.id} cannot be approved from status APPROVED`,
    })
  })

  it('leaves everything unchanged when no copy is available', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    const book = readDb().books.find((candidate) => candidate.id === request.bookId)

    mutate((draft) => {
      for (const copy of draft.bookCopies.filter((candidate) => candidate.bookId === request.bookId)) {
        bookCopiesRepository.update(draft, copy.id, { status: 'MAINTENANCE' })
      }
    })

    const before = readDb()
    const requestBefore = before.bookRequests.find((candidate) => candidate.id === request.id)
    const loansBefore = before.loans.length

    await expect(
      bookRequestService.approveBookRequest(request.id),
    ).rejects.toMatchObject({
      status: 409,
      message: `No copies of "${book.title}" are currently available for approval`,
    })

    const after = readDb()
    expect(after.bookRequests.find((candidate) => candidate.id === request.id)).toEqual(
      requestBefore,
    )
    expect(after.loans).toHaveLength(loansBefore)
    expect(
      after.bookCopies
        .filter((copy) => copy.bookId === request.bookId)
        .every((copy) => copy.status === 'MAINTENANCE'),
    ).toBe(true)
  })

  it('leaves everything unchanged when the copy belongs to another book', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    const otherCopy = readDb().bookCopies.find(
      (copy) => copy.bookId !== request.bookId && copy.status === 'AVAILABLE',
    )
    const before = readDb()
    const requestBefore = before.bookRequests.find((candidate) => candidate.id === request.id)

    await expect(
      bookRequestService.approveBookRequest(request.id, { bookCopyId: otherCopy.id }),
    ).rejects.toMatchObject({
      status: 400,
      message: `Book copy ${otherCopy.id} does not belong to book ${request.bookId}`,
    })

    const after = readDb()
    expect(after.bookRequests.find((candidate) => candidate.id === request.id)).toEqual(
      requestBefore,
    )
    expect(after.loans).toHaveLength(before.loans.length)
    expect(after.bookCopies.find((copy) => copy.id === otherCopy.id).status).toBe('AVAILABLE')
  })

  it('validates the approve payload and missing request', async () => {
    signIn('LIBRARIAN')
    await expect(
      bookRequestService.approveBookRequest(999999),
    ).rejects.toMatchObject({
      status: 404,
      message: 'Book request not found with id 999999',
    })
    const request = pendingWithAvailableCopy()
    await expect(
      bookRequestService.approveBookRequest(request.id, { bookCopyId: 'abc' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      bookRequestService.approveBookRequest(request.id, { bookCopyId: 0 }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Book copy not found with id 0',
    })
  })
})

describe('bookRequestService rejection', () => {
  it('rejects a pending request with an optional note', async () => {
    signIn('LIBRARIAN')
    const request = readDb().bookRequests.find((candidate) => candidate.status === 'PENDING')

    const rejected = await bookRequestService.rejectBookRequest(request.id, {
      note: 'Not available this term',
    })

    expect(rejected).toMatchObject({
      id: request.id,
      status: 'REJECTED',
      decisionNote: 'Not available this term',
      decidedById: 1,
      decidedByName: 'Olivia Bennett',
      loanId: null,
      loanStatus: null,
      version: request.version + 1,
    })
    expect(typeof rejected.decidedAt).toBe('string')
    expect(readDb().bookRequests.find((candidate) => candidate.id === request.id)).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Not available this term',
    })
  })

  it('cancels out an approved request and rejects a second decision', async () => {
    signIn('LIBRARIAN')
    const request = pendingWithAvailableCopy()
    await bookRequestService.approveBookRequest(request.id)

    await expect(
      bookRequestService.rejectBookRequest(request.id, { note: 'too late' }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book request ${request.id} cannot be rejected from status APPROVED`,
    })
  })

  it('validates a note longer than 500 characters without changing the request', async () => {
    signIn('LIBRARIAN')
    const request = readDb().bookRequests.find((candidate) => candidate.status === 'PENDING')

    await expect(
      bookRequestService.rejectBookRequest(request.id, { note: 'x'.repeat(501) }),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(readDb().bookRequests.find((candidate) => candidate.id === request.id).status).toBe(
      'PENDING',
    )
  })
})

describe('bookRequestService persistence', () => {
  it('keeps a created request after a fresh read', async () => {
    signIn('MEMBER')
    const db = readDb()
    const book = db.books.find(
      (candidate) =>
        !db.bookRequests.some(
          (request) => request.userId === 3 && request.bookId === candidate.id && request.status === 'PENDING',
        ),
    )

    const created = await bookRequestService.createBookRequest({ bookId: book.id })
    const reloaded = readDb()
    expect(reloaded.bookRequests.find((request) => request.id === created.id)).toMatchObject({
      userId: 3,
      bookId: book.id,
      status: 'PENDING',
    })

    // A duplicate check on the reloaded document still sees the request.
    await expect(
      bookRequestService.createBookRequest({ bookId: book.id }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
  })
})
