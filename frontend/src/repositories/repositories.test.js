import { beforeEach, describe, expect, it } from 'vitest'
import { buildSeedDocument } from '../storage/seed.js'
import {
  bookCopiesRepository,
  bookRequestsRepository,
  booksRepository,
  categoriesRepository,
  finesRepository,
  loansRepository,
  reservationsRepository,
  usersRepository,
} from './index.js'
import {
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ResourceInUseError,
} from '../lib/errors.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

function newUser(overrides = {}) {
  return {
    fullName: 'New Person',
    email: 'new.person@example.com',
    phoneNumber: '555-9999',
    role: 'MEMBER',
    active: true,
    passwordHash: 'hash',
    passwordSalt: 'salt',
    passwordIterations: 1,
    ...overrides,
  }
}

function availableCopy(db) {
  return db.bookCopies.find(
    (copy) => copy.status === 'AVAILABLE' && !db.loans.some((loan) => loan.bookCopyId === copy.id),
  )
}

let db

beforeEach(async () => {
  db = await buildSeedDocument({ now: NOW, iterations: 1 })
})

describe('users repository', () => {
  it('inserts with a generated id and reads by email', () => {
    const created = usersRepository.insert(db, newUser())
    expect(created.id).toBe(16)
    expect(created.version).toBe(0)
    expect(db.counters.user).toBe(16)
    expect(usersRepository.findByEmail(db, 'NEW.PERSON@example.com')?.id).toBe(16)
    expect(usersRepository.existsByEmail(db, 'new.person@example.com')).toBe(true)
    expect(usersRepository.countByRole(db, 'MEMBER')).toBe(13)
  })

  it('rejects duplicate emails and duplicate ids', () => {
    usersRepository.insert(db, newUser())
    expect(() => usersRepository.insert(db, newUser({ email: 'NEW.PERSON@example.com' }))).toThrow(
      DuplicateResourceError,
    )
    expect(() => usersRepository.insert(db, newUser({ id: 1 }))).toThrow(
      DuplicateResourceError,
    )
  })

  it('updates without changing the id and increments the version', () => {
    const created = usersRepository.insert(db, newUser())
    const updated = usersRepository.update(db, created.id, { fullName: 'Renamed Person' })
    expect(updated.id).toBe(created.id)
    expect(updated.fullName).toBe('Renamed Person')
    expect(updated.version).toBe(1)
    expect(usersRepository.findById(db, created.id).fullName).toBe('Renamed Person')
  })

  it('refuses to delete a referenced user but deletes an unreferenced one', () => {
    expect(() => usersRepository.remove(db, 1)).toThrow(ResourceInUseError)
    const created = usersRepository.insert(db, newUser())
    expect(usersRepository.remove(db, created.id)).toMatchObject({ id: created.id })
    expect(usersRepository.findById(db, created.id)).toBeNull()
  })

  it('reports missing records with NotFoundError', () => {
    expect(() => usersRepository.update(db, 9999, { fullName: 'Nobody' })).toThrow(NotFoundError)
    expect(() => usersRepository.remove(db, 9999)).toThrow(NotFoundError)
  })
})

describe('categories repository', () => {
  it('inserts, finds by name, and rejects duplicates', () => {
    const created = categoriesRepository.insert(db, {
      name: 'Poetry',
      description: 'Verse.',
    })
    expect(created.id).toBe(13)
    expect(categoriesRepository.findByName(db, 'poetry')?.id).toBe(13)
    expect(() => categoriesRepository.insert(db, { name: 'POETRY' })).toThrow(
      DuplicateResourceError,
    )
  })

  it('refuses to delete a category referenced by books', () => {
    expect(() => categoriesRepository.remove(db, 1)).toThrow(ResourceInUseError)
  })

  it('returns a page with the Spring-compatible shape', () => {
    const page = categoriesRepository.page(db, null, { page: 0, size: 5, sort: 'name,asc' })
    expect(page.content).toHaveLength(5)
    expect(page.totalElements).toBe(12)
    expect(page.totalPages).toBe(3)
    expect(page.first).toBe(true)
    expect(page.last).toBe(false)
  })
})

describe('books repository', () => {
  it('inserts with a generated id and finds by exact ISBN', () => {
    const created = booksRepository.insert(db, {
      isbn: '9781400000999',
      title: 'A New Book',
      author: 'An Author',
      publisher: 'A Publisher',
      publicationYear: 2020,
      description: 'Description',
      categoryId: 1,
    })
    expect(created.id).toBe(51)
    expect(created.categoryName).toBeUndefined()
    expect(booksRepository.findByIsbn(db, '9781400000999')?.id).toBe(51)
    expect(booksRepository.existsByIsbn(db, '9781400000999')).toBe(true)
    expect(booksRepository.existsByCategoryId(db, 1)).toBe(true)
  })

  it('rejects duplicate ISBNs and invalid category references', () => {
    expect(() =>
      booksRepository.insert(db, {
        isbn: db.books[0].isbn,
        title: 'Duplicate',
        author: 'Author',
        categoryId: 1,
      }),
    ).toThrow(DuplicateResourceError)

    expect(() =>
      booksRepository.insert(db, {
        isbn: '9781400000888',
        title: 'Bad Category',
        author: 'Author',
        categoryId: 9999,
      }),
    ).toThrow(InvalidReferenceError)
  })

  it('updates the title and refreshes updatedAt', () => {
    const updated = booksRepository.update(db, 1, { title: 'Renamed Book' })
    expect(updated.title).toBe('Renamed Book')
    expect(updated.version).toBe(1)
    expect(updated.updatedAt).toBeTruthy()
  })

  it('refuses to delete a book that still has copies', () => {
    expect(() => booksRepository.remove(db, 1)).toThrow(ResourceInUseError)
  })

  it('searches title/author with contains semantics and ISBN exactly', () => {
    const byTitle = booksRepository.search(db, { title: 'dune' })
    expect(byTitle.map((book) => book.id)).toContain(7)
    const byAuthor = booksRepository.search(db, { author: 'orwell' })
    expect(byAuthor.length).toBeGreaterThan(0)
    const byIsbn = booksRepository.search(db, { isbn: db.books[0].isbn })
    expect(byIsbn).toHaveLength(1)
  })
})

describe('book copies repository', () => {
  it('inserts, finds by copy code, and groups by book/status', () => {
    const created = bookCopiesRepository.insert(db, {
      copyCode: 'COPY-001-99',
      bookId: 1,
      status: 'AVAILABLE',
      acquiredAt: '2026-12-05T09:00:00.000',
    })
    expect(created.id).toBe(174)
    expect(bookCopiesRepository.findByCopyCode(db, 'COPY-001-99')?.id).toBe(174)
    expect(bookCopiesRepository.findByBookId(db, 1)).toHaveLength(3)
    expect(bookCopiesRepository.findByBookIdAndStatus(db, 1, 'AVAILABLE').length).toBeGreaterThan(0)
    expect(bookCopiesRepository.countByStatus(db, 'LOANED')).toBe(16)
    expect(() => bookCopiesRepository.insert(db, { copyCode: 'COPY-001-99', bookId: 1 })).toThrow(
      DuplicateResourceError,
    )
  })

  it('rejects an invalid book reference', () => {
    expect(() =>
      bookCopiesRepository.insert(db, { copyCode: 'COPY-999-01', bookId: 9999 }),
    ).toThrow(InvalidReferenceError)
  })

  it('refuses to delete a copy referenced by a loan', () => {
    expect(() => bookCopiesRepository.remove(db, db.loans[0].bookCopyId)).toThrow(
      ResourceInUseError,
    )
  })

  it('updates the status directly', () => {
    const created = bookCopiesRepository.insert(db, {
      copyCode: 'COPY-001-98',
      bookId: 1,
      status: 'AVAILABLE',
    })
    const updated = bookCopiesRepository.update(db, created.id, { status: 'MAINTENANCE' })
    expect(updated.status).toBe('MAINTENANCE')
    expect(updated.version).toBe(1)
  })
})

describe('loans repository', () => {
  it('inserts an active loan for an available copy', () => {
    const copy = availableCopy(db)
    const created = loansRepository.insert(db, {
      userId: 3,
      bookCopyId: copy.id,
      issueDate: '2026-12-05',
      dueDate: '2026-12-19',
      returnDate: null,
      status: 'ACTIVE',
    })
    expect(created.id).toBe(41)
    expect(created.createdAt).toBeTruthy()
    expect(loansRepository.findActiveByBookCopyId(db, copy.id)?.id).toBe(41)
    expect(loansRepository.findByUserId(db, 3).length).toBeGreaterThan(0)
    expect(loansRepository.findByStatus(db, 'ACTIVE')).toHaveLength(17)
    expect(loansRepository.findOverdue(db, '2026-12-05')).toHaveLength(6)
  })

  it('rejects invalid user and copy references', () => {
    const copy = availableCopy(db)
    expect(() =>
      loansRepository.insert(db, {
        userId: 9999,
        bookCopyId: copy.id,
        issueDate: '2026-12-05',
        dueDate: '2026-12-19',
        status: 'ACTIVE',
      }),
    ).toThrow(InvalidReferenceError)
    expect(() =>
      loansRepository.insert(db, {
        userId: 3,
        bookCopyId: 9999,
        issueDate: '2026-12-05',
        dueDate: '2026-12-19',
        status: 'ACTIVE',
      }),
    ).toThrow(InvalidReferenceError)
  })

  it('updates a return and refuses to delete a loan with a fine', () => {
    const updated = loansRepository.update(db, 1, {
      returnDate: '2026-12-05',
      status: 'RETURNED',
    })
    expect(updated.status).toBe('RETURNED')
    expect(updated.version).toBe(1)

    expect(() => loansRepository.remove(db, db.fines[0].loanId)).toThrow(ResourceInUseError)
  })
})

describe('fines repository', () => {
  it('inserts, finds by loan/user, and sums unpaid amounts', () => {
    const loan = db.loans.find(
      (candidate) => !db.fines.some((fine) => fine.loanId === candidate.id),
    )
    const created = finesRepository.insert(db, {
      loanId: loan.id,
      amount: 1.25,
      status: 'UNPAID',
      assessedAt: '2026-12-05T10:00:00.000',
      paidAt: null,
    })
    expect(created.id).toBe(11)
    expect(finesRepository.findOneByLoanId(db, loan.id)?.id).toBe(11)
    expect(finesRepository.findByUserId(db, loan.userId).length).toBeGreaterThan(0)
    expect(finesRepository.sumUnpaidAmount(db)).toBeGreaterThan(0)
    expect(finesRepository.findByStatus(db, 'PAID')).toHaveLength(4)
  })

  it('rejects an invalid loan reference and rounds the amount', () => {
    const loan = db.loans.find(
      (candidate) => !db.fines.some((fine) => fine.loanId === candidate.id),
    )
    expect(() =>
      finesRepository.insert(db, {
        loanId: 9999,
        amount: 1,
        status: 'UNPAID',
        assessedAt: '2026-12-05T10:00:00.000',
      }),
    ).toThrow(InvalidReferenceError)

    const created = finesRepository.insert(db, {
      loanId: loan.id,
      amount: 1.005,
      status: 'UNPAID',
      assessedAt: '2026-12-05T10:00:00.000',
    })
    expect(created.amount).toBe(1.01)
  })

  it('updates an unpaid fine to paid', () => {
    const unpaid = db.fines.find((fine) => fine.status === 'UNPAID')
    const updated = finesRepository.update(db, unpaid.id, {
      status: 'PAID',
      paidAt: '2026-12-05T10:00:00.000',
    })
    expect(updated.status).toBe('PAID')
    expect(updated.version).toBe(1)
  })
})

describe('reservations repository', () => {
  it('inserts, filters, and computes queue positions', () => {
    const created = reservationsRepository.insert(db, {
      userId: 4,
      bookId: 1,
      reservationDate: '2026-12-05T09:00:00.000',
      status: 'WAITING',
      queuePosition: 1,
      expiresAt: '2026-12-07T09:00:00.000',
    })
    expect(created.id).toBe(25)
    expect(reservationsRepository.findByBookId(db, 1).length).toBeGreaterThan(0)
    expect(reservationsRepository.findByBookIdAndStatus(db, 1, 'WAITING').length).toBeGreaterThan(0)
    expect(reservationsRepository.existsByUserId(db, 4)).toBe(true)
    expect(
      reservationsRepository.existsActiveByUserAndBook(db, 4, 1, { now: NOW.toISOString() }),
    ).toBe(true)
    expect(reservationsRepository.maxQueuePosition(db, 7, { now: NOW.toISOString() })).toBe(4)
  })

  it('rejects invalid user and book references', () => {
    expect(() =>
      reservationsRepository.insert(db, {
        userId: 9999,
        bookId: 1,
        reservationDate: '2026-12-05T09:00:00.000',
        status: 'WAITING',
        queuePosition: 1,
      }),
    ).toThrow(InvalidReferenceError)
    expect(() =>
      reservationsRepository.insert(db, {
        userId: 4,
        bookId: 9999,
        reservationDate: '2026-12-05T09:00:00.000',
        status: 'WAITING',
        queuePosition: 1,
      }),
    ).toThrow(InvalidReferenceError)
  })

  it('updates the reservation status', () => {
    const waiting = db.reservations.find((reservation) => reservation.status === 'WAITING')
    const updated = reservationsRepository.update(db, waiting.id, { status: 'CANCELLED' })
    expect(updated.status).toBe('CANCELLED')
    expect(updated.version).toBe(1)
  })
})

describe('book requests repository', () => {
  it('inserts pending requests and finds them by user/book', () => {
    const created = bookRequestsRepository.insert(db, {
      userId: 4,
      bookId: 1,
      status: 'PENDING',
      requestedAt: '2026-12-05T09:00:00.000',
    })
    expect(created.id).toBe(14)
    expect(created.decidedAt).toBeNull()
    expect(bookRequestsRepository.findPendingByUserAndBook(db, 4, 1)?.id).toBe(14)
    expect(bookRequestsRepository.findByStatus(db, 'PENDING')).toHaveLength(8)
    expect(bookRequestsRepository.existsByUserId(db, 4)).toBe(true)
  })

  it('rejects invalid references, including a missing deciding user or loan', () => {
    expect(() =>
      bookRequestsRepository.insert(db, {
        userId: 4,
        bookId: 9999,
        status: 'PENDING',
      }),
    ).toThrow(InvalidReferenceError)

    expect(() =>
      bookRequestsRepository.insert(db, {
        userId: 4,
        bookId: 1,
        status: 'APPROVED',
        decidedById: 9999,
      }),
    ).toThrow(InvalidReferenceError)

    expect(() =>
      bookRequestsRepository.insert(db, {
        userId: 4,
        bookId: 1,
        status: 'APPROVED',
        loanId: 9999,
      }),
    ).toThrow(InvalidReferenceError)
  })

  it('records a decision on an existing request', () => {
    const pending = db.bookRequests.find((request) => request.status === 'PENDING')
    const updated = bookRequestsRepository.update(db, pending.id, {
      status: 'REJECTED',
      decidedAt: '2026-12-05T09:00:00.000',
      decidedById: 1,
      decisionNote: 'Not available',
    })
    expect(updated.status).toBe('REJECTED')
    expect(updated.decisionNote).toBe('Not available')
    expect(updated.version).toBe(1)
  })
})

describe('shared repository behavior', () => {
  it('keeps counters monotonic for explicit ids', () => {
    const created = categoriesRepository.insert(db, { id: 100, name: 'Future' })
    expect(created.id).toBe(100)
    expect(db.counters.category).toBe(100)
    const next = categoriesRepository.insert(db, { name: 'After Future' })
    expect(next.id).toBe(101)
  })

  it('rejects unknown explicit ids that are not positive integers', () => {
    expect(() => usersRepository.insert(db, newUser({ id: -1 }))).toThrow(/positive integer/)
    expect(() => usersRepository.insert(db, newUser({ id: 1.5 }))).toThrow(/positive integer/)
  })

  it('supports paging beyond the last page without errors', () => {
    const page = usersRepository.page(db, null, { page: 99, size: 20, sort: 'id,asc' })
    expect(page.content).toEqual([])
    expect(page.totalElements).toBe(15)
    expect(page.totalPages).toBe(1)
    expect(page.last).toBe(true)
  })
})
