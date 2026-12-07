import { describe, expect, it } from 'vitest'
import {
  buildSeedDocument,
  copyCode,
  copiesForBook,
  isbn13,
} from './seed.js'
import { DEMO_PASSWORD, USERS } from './demoData.js'
import { verifyPassword } from '../lib/password.js'
import { addDays, daysBetweenDateOnly, toDateOnly } from '../lib/clock.js'
import { validateDocument } from './validate.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)
const OPTIONS = { now: NOW, iterations: 1 }

async function seed(overrides = {}) {
  return buildSeedDocument({ ...OPTIONS, ...overrides })
}

describe('demo seed', () => {
  it('creates the exact demo dataset and counters', async () => {
    const db = await seed()
    expect(db.schemaVersion).toBe(1)
    expect(db.seededAt).toBe(NOW.toISOString())
    expect(db.users).toHaveLength(15)
    expect(db.categories).toHaveLength(12)
    expect(db.books).toHaveLength(50)
    expect(db.bookCopies).toHaveLength(173)
    expect(db.loans).toHaveLength(40)
    expect(db.fines).toHaveLength(10)
    expect(db.reservations).toHaveLength(24)
    expect(db.bookRequests).toHaveLength(13)
    expect(db.counters).toEqual({
      user: 15,
      category: 12,
      book: 50,
      bookCopy: 173,
      loan: 40,
      fine: 10,
      reservation: 24,
      bookRequest: 13,
    })
    expect(() => validateDocument(db)).not.toThrow()
  })

  it('preserves user ids, order, roles, and demo credentials', async () => {
    const db = await seed()
    expect(db.users.map((user) => user.id)).toEqual(
      Array.from({ length: 15 }, (_, index) => index + 1),
    )
    expect(db.users[0]).toMatchObject({
      id: 1,
      fullName: 'Olivia Bennett',
      email: 'demo.librarian1@example.com',
      role: 'LIBRARIAN',
      active: true,
    })
    expect(db.users[14]).toMatchObject({
      id: 15,
      fullName: 'Priya Raman',
      email: 'demo.admin@example.com',
      role: 'ADMIN',
    })

    const salts = new Set(db.users.map((user) => user.passwordSalt))
    const hashes = new Set(db.users.map((user) => user.passwordHash))
    expect(salts.size).toBe(15)
    expect(hashes.size).toBe(15)
    for (const user of db.users) {
      expect(user.passwordIterations).toBe(1)
      expect(user).not.toHaveProperty('password')
      expect(JSON.stringify(user)).not.toContain(DEMO_PASSWORD)
      await expect(verifyPassword(DEMO_PASSWORD, user)).resolves.toBe(true)
      await expect(verifyPassword('wrong-password', user)).resolves.toBe(false)
    }
  })

  it('generates deterministic ISBNs and copy codes', async () => {
    const db = await seed()
    expect(isbn13(1)).toHaveLength(13)
    expect(isbn13(2)).toBe('9781400000029')
    expect(isbn13(25)).toBe('9781400000258')
    expect(copiesForBook(1)).toBe(2)
    expect(copiesForBook(2)).toBe(3)
    expect(copiesForBook(3)).toBe(4)
    expect(copiesForBook(4)).toBe(5)
    expect(copiesForBook(5)).toBe(2)
    expect(copyCode(7, 1)).toBe('COPY-007-01')
    expect(db.books[0].isbn).toBe(isbn13(1))
    expect(db.bookCopies[0].copyCode).toBe('COPY-001-01')
    expect(db.bookCopies[172].copyCode).toBe(copyCode(50, 3))
  })

  it('assigns categories and copies exactly as the backend seeder', async () => {
    const db = await seed()
    expect(db.categories.map((category) => category.name)).toEqual([
      'Fiction',
      'Science Fiction',
      'Fantasy',
      'Mystery & Thriller',
      'Romance',
      'History',
      'Science & Technology',
      'Computers & Programming',
      'Business & Economics',
      'Self-Help',
      'Biography',
      "Children's Literature",
    ])
    expect(db.books[0].categoryId).toBe(1)
    expect(db.books[0].categoryName).toBe('Fiction')

    const counts = new Map()
    for (const copy of db.bookCopies) {
      counts.set(copy.bookId, (counts.get(copy.bookId) ?? 0) + 1)
    }
    for (const book of db.books) {
      expect(counts.get(book.id)).toBe(copiesForBook(book.id))
    }

    const statuses = db.bookCopies.reduce((accumulator, copy) => {
      accumulator[copy.status] = (accumulator[copy.status] ?? 0) + 1
      return accumulator
    }, {})
    expect(statuses).toEqual({
      AVAILABLE: 148,
      LOANED: 16,
      RESERVED: 2,
      MAINTENANCE: 4,
      LOST: 3,
    })

    const expectedSpecial = [
      [7, 2, 'RESERVED'],
      [29, 2, 'RESERVED'],
      [20, 2, 'MAINTENANCE'],
      [42, 3, 'MAINTENANCE'],
      [48, 4, 'MAINTENANCE'],
      [6, 3, 'MAINTENANCE'],
      [34, 3, 'LOST'],
      [45, 2, 'LOST'],
      [28, 5, 'LOST'],
    ]
    for (const [bookNumber, copyNumber, status] of expectedSpecial) {
      const copy = db.bookCopies.find(
        (candidate) => candidate.copyCode === copyCode(bookNumber, copyNumber),
      )
      expect(copy?.status).toBe(status)
    }

    const firstBookCopy = db.bookCopies[0]
    expect(toDateOnly(firstBookCopy.acquiredAt)).toBe(
      toDateOnly(addDays(NOW, -(60 + 3))),
    )
  })

  it('creates 40 loans with backend date rules and no reused copy', async () => {
    const db = await seed()
    expect(db.loans.map((loan) => loan.id)).toEqual(
      Array.from({ length: 40 }, (_, index) => index + 1),
    )
    const active = db.loans.filter((loan) => loan.status === 'ACTIVE')
    const returned = db.loans.filter((loan) => loan.status === 'RETURNED')
    expect(active).toHaveLength(16)
    expect(returned).toHaveLength(24)

    const today = toDateOnly(NOW)
    const copiesById = new Map(db.bookCopies.map((copy) => [copy.id, copy]))
    const usersById = new Map(db.users.map((user) => [user.id, user]))
    const usedCopies = new Set()

    for (const loan of db.loans) {
      expect(loan.dueDate).toBe(toDateOnly(addDays(loan.issueDate, 14)))
      const copy = copiesById.get(loan.bookCopyId)
      const user = usersById.get(loan.userId)
      expect(copy).toBeTruthy()
      expect(user).toBeTruthy()
      expect(loan.userFullName).toBe(user.fullName)
      expect(loan.copyCode).toBe(copy.copyCode)
      expect(loan.bookId).toBe(copy.bookId)
      expect(loan.bookTitle).toBe(copy.bookTitle)
      expect(usedCopies.has(loan.bookCopyId)).toBe(false)
      usedCopies.add(loan.bookCopyId)

      if (loan.status === 'ACTIVE') {
        expect(loan.returnDate).toBeNull()
        expect(copy.status).toBe('LOANED')
        expect(daysBetweenDateOnly(loan.issueDate, today)).toBeGreaterThanOrEqual(3)
      } else {
        expect(loan.returnDate).not.toBeNull()
        expect(copy.status).not.toBe('LOANED')
      }
    }
  })

  it('creates 10 late fines with exact amounts, dates, and links', async () => {
    const db = await seed()
    const finesByStatus = db.fines.reduce((accumulator, fine) => {
      accumulator[fine.status] = (accumulator[fine.status] ?? 0) + 1
      return accumulator
    }, {})
    expect(finesByStatus).toEqual({ UNPAID: 4, PAID: 4, WAIVED: 2 })

    for (const fine of db.fines) {
      const loan = db.loans.find((candidate) => candidate.id === fine.loanId)
      expect(loan).toBeTruthy()
      expect(loan.status).toBe('RETURNED')
      const overdueDays = daysBetweenDateOnly(loan.dueDate, loan.returnDate)
      expect(overdueDays).toBeGreaterThan(0)
      expect(fine.amount).toBe(Number((overdueDays * 0.5).toFixed(2)))
      expect(toDateOnly(fine.assessedAt)).toBe(loan.returnDate)
      expect(new Date(fine.assessedAt).getHours()).toBe(10)
      if (fine.status === 'PAID') {
        expect(toDateOnly(fine.paidAt)).toBe(
          toDateOnly(addDays(fine.assessedAt, 3)),
        )
      } else {
        expect(fine.paidAt).toBeNull()
      }
    }

    const lateLoans = db.loans.filter(
      (loan) => loan.status === 'RETURNED' && loan.returnDate && loan.returnDate > loan.dueDate,
    )
    expect(lateLoans).toHaveLength(10)
    expect(new Set(db.fines.map((fine) => fine.loanId))).toEqual(
      new Set(lateLoans.map((loan) => loan.id)),
    )
  })

  it('groups reservations by book and assigns sequential queue positions', async () => {
    const db = await seed()
    expect(db.reservations).toHaveLength(24)

    const byBook = new Map()
    for (const reservation of db.reservations) {
      if (!byBook.has(reservation.bookId)) {
        byBook.set(reservation.bookId, [])
      }
      byBook.get(reservation.bookId).push(reservation)
    }
    for (const rows of byBook.values()) {
      expect(rows.map((reservation) => reservation.queuePosition)).toEqual(
        Array.from({ length: rows.length }, (_, index) => index + 1),
      )
    }

    const book7 = db.reservations.filter((reservation) => reservation.bookId === 7)
    expect(book7.map((reservation) => reservation.queuePosition)).toEqual([1, 2, 3, 4])
    const book11 = db.reservations.filter((reservation) => reservation.bookId === 11)
    expect(book11.map((reservation) => reservation.queuePosition)).toEqual([1, 2, 3])

    const expiredWaiting = db.reservations.filter(
      (reservation) =>
        reservation.status === 'WAITING' && new Date(reservation.expiresAt) < NOW,
    )
    expect(expiredWaiting).toHaveLength(3)
    const activeReservations = db.reservations.filter(
      (reservation) =>
        (reservation.status === 'WAITING' || reservation.status === 'READY_FOR_PICKUP') &&
        new Date(reservation.expiresAt) >= NOW,
    )
    expect(activeReservations).toHaveLength(9)

    const statuses = db.reservations.reduce((accumulator, reservation) => {
      accumulator[reservation.status] = (accumulator[reservation.status] ?? 0) + 1
      return accumulator
    }, {})
    expect(statuses).toEqual({
      WAITING: 10,
      READY_FOR_PICKUP: 2,
      FULFILLED: 6,
      CANCELLED: 6,
    })
  })

  it('links approved requests to the correct loan and keeps rejected notes', async () => {
    const db = await seed()
    expect(db.bookRequests.map((request) => request.id)).toEqual(
      Array.from({ length: 13 }, (_, index) => index + 1),
    )
    const byStatus = db.bookRequests.reduce((accumulator, request) => {
      accumulator[request.status] = (accumulator[request.status] ?? 0) + 1
      return accumulator
    }, {})
    expect(byStatus).toEqual({ PENDING: 7, APPROVED: 3, REJECTED: 3 })

    for (const request of db.bookRequests) {
      expect(request.requestedAt).toBeTruthy()
      if (request.status === 'PENDING') {
        expect(request.decidedAt).toBeNull()
        expect(request.decidedById).toBeNull()
        expect(request.loanId).toBeNull()
      } else {
        expect(new Date(request.decidedAt).getTime() - new Date(request.requestedAt).getTime()).toBe(
          6 * 60 * 60 * 1000,
        )
        expect(request.decidedById).toBe(1)
        expect(request.decidedByName).toBe('Olivia Bennett')
      }
      if (request.status === 'APPROVED') {
        const loan = db.loans.find((candidate) => candidate.id === request.loanId)
        expect(loan).toBeTruthy()
        expect(loan.userId).toBe(request.userId)
        expect(loan.bookId).toBe(request.bookId)
      }
      if (request.status === 'REJECTED') {
        expect(request.decisionNote).toBeTruthy()
        expect(request.loanId).toBeNull()
      }
    }
  })

  it('assigns ids in the same insert order as the backend seeder', async () => {
    const db = await seed()

    // Loans follow catalogue order.
    expect(db.loans.slice(0, 3).map((loan) => [loan.bookId, loan.userId])).toEqual([
      [7, 3],
      [29, 4],
      [1, 5],
    ])

    // Reservations are grouped by book in first-appearance order, exactly like
    // the Java seeder's LinkedHashMap, before ids are allocated.
    expect(db.reservations.slice(0, 6).map((reservation) => reservation.bookId)).toEqual([
      3, 15, 27, 18, 44, 49,
    ])
    const book7 = db.reservations.filter((reservation) => reservation.bookId === 7)
    expect(book7.map((reservation) => reservation.id)).toEqual([13, 14, 15, 16])

    // Requests follow catalogue order.
    expect(db.bookRequests.slice(0, 3).map((request) => request.bookId)).toEqual([5, 24, 27])
    expect(db.bookRequests[7]).toMatchObject({ id: 8, status: 'APPROVED', bookId: 25 })
    expect(db.bookRequests[10]).toMatchObject({ id: 11, status: 'REJECTED', bookId: 45 })
  })

  it('uses the catalog user ordering for demo sign-in accounts', async () => {
    const db = await seed()
    expect(db.users.map((user) => user.email)).toEqual(USERS.map((user) => user.email))
  })
})
