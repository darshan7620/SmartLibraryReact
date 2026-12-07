import { beforeEach, describe, expect, it } from 'vitest'
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js'
import { addDays, toDateOnly, toLocalDateTime } from '../lib/clock.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import { getDashboardStats } from './dashboardService.js'
import { getDashboardStats as getDashboardStatsApi } from '../api/dashboard.js'
import * as loanService from './loanService.js'
import * as fineService from './fineService.js'
import * as reservationService from './reservationService.js'
import * as bookRequestService from './bookRequestService.js'
import { booksRepository } from '../repositories/books.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { usersRepository } from '../repositories/users.js'
import { loansRepository } from '../repositories/loans.js'
import { finesRepository } from '../repositories/fines.js'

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

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('dashboardService permissions and contract', () => {
  it('requires authenticated staff and rejects members/unauthenticated users', async () => {
    await expect(getDashboardStats()).rejects.toBeInstanceOf(UnauthorizedError)

    signIn('MEMBER')
    await expect(getDashboardStats()).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('returns the exact DashboardStatsResponse shape used by the UI', async () => {
    signIn('ADMIN')
    const stats = await getDashboardStats()

    expect(Object.keys(stats).sort()).toEqual(
      [
        'activeLoans',
        'availableCopies',
        'borrowedCopies',
        'outstandingFines',
        'overdueLoans',
        'pendingRequests',
        'totalBookCopies',
        'totalBooks',
        'totalLibrarians',
        'totalStudents',
      ].sort(),
    )
    for (const value of Object.values(stats)) {
      expect(typeof value).toBe('number')
    }
  })

  it('API adapter preserves export and Axios-like error shape', async () => {
    signIn('MEMBER')
    await expect(getDashboardStatsApi()).rejects.toMatchObject({
      response: {
        status: 403,
        data: { message: 'Access denied', path: '/api/v1/dashboard/stats' },
      },
    })
  })
})

describe('dashboardService calculations', () => {
  it('returns zeros for empty storage', async () => {
    clearDb()
    writeDb({
      schemaVersion: 1,
      counters: {
        user: 0,
        category: 0,
        book: 0,
        bookCopy: 0,
        loan: 0,
        fine: 0,
        reservation: 0,
        bookRequest: 0,
      },
      users: [],
      categories: [],
      books: [],
      bookCopies: [],
      loans: [],
      fines: [],
      reservations: [],
      bookRequests: [],
    })
    signIn('LIBRARIAN')

    await expect(getDashboardStats()).resolves.toEqual({
      totalBooks: 0,
      totalBookCopies: 0,
      availableCopies: 0,
      borrowedCopies: 0,
      totalStudents: 0,
      totalLibrarians: 0,
      pendingRequests: 0,
      activeLoans: 0,
      overdueLoans: 0,
      outstandingFines: 0,
    })
  })

  it('matches backend-style calculations for populated storage', async () => {
    signIn('ADMIN')
    const db = readDb()

    const expected = {
      totalBooks: db.books.length,
      totalBookCopies: db.bookCopies.length,
      availableCopies: db.bookCopies.filter((c) => c.status === 'AVAILABLE').length,
      borrowedCopies: db.bookCopies.filter((c) => c.status === 'LOANED').length,
      totalStudents: db.users.filter((u) => u.role === 'MEMBER').length,
      totalLibrarians: db.users.filter((u) => u.role === 'LIBRARIAN').length,
      pendingRequests: db.bookRequests.filter((r) => r.status === 'PENDING').length,
      activeLoans: db.loans.filter((l) => l.status === 'ACTIVE').length,
      overdueLoans: db.loans.filter(
        (l) => l.status === 'ACTIVE' && l.dueDate < today(),
      ).length,
      outstandingFines: Number(
        db.fines
          .filter((f) => f.status === 'UNPAID')
          .reduce((sum, f) => sum + Number(f.amount || 0), 0)
          .toFixed(2),
      ),
    }

    await expect(getDashboardStats()).resolves.toEqual(expected)
  })

  it('counts overdue as ACTIVE loans with dueDate strictly before today and sums only UNPAID fines', async () => {
    signIn('LIBRARIAN')
    mutate((draft) => {
      const availableCopy = draft.bookCopies.find((c) => c.status === 'AVAILABLE')
      availableCopy.status = 'LOANED'
      const dueTodayLoan = loansRepository.insert(draft, {
        userId: 3,
        bookCopyId: availableCopy.id,
        issueDate: today(),
        dueDate: today(),
        returnDate: null,
        status: 'ACTIVE',
        createdAt: toLocalDateTime(new Date()),
      })

      const availableCopy2 = draft.bookCopies.find((c) => c.status === 'AVAILABLE')
      availableCopy2.status = 'LOANED'
      const overdueLoan = loansRepository.insert(draft, {
        userId: 3,
        bookCopyId: availableCopy2.id,
        issueDate: toDateOnly(addDays(new Date(), -20)),
        dueDate: toDateOnly(addDays(new Date(), -1)),
        returnDate: null,
        status: 'ACTIVE',
        createdAt: toLocalDateTime(new Date()),
      })

      finesRepository.insert(draft, {
        loanId: dueTodayLoan.id,
        amount: 1.11,
        status: 'PAID',
        assessedAt: toLocalDateTime(new Date()),
        paidAt: toLocalDateTime(new Date()),
      })
      finesRepository.insert(draft, {
        loanId: overdueLoan.id,
        amount: 2.22,
        status: 'UNPAID',
        assessedAt: toLocalDateTime(new Date()),
        paidAt: null,
      })
      // waived fine should not be counted
      finesRepository.insert(draft, {
        loanId: overdueLoan.id,
        amount: 9.99,
        status: 'WAIVED',
        assessedAt: toLocalDateTime(new Date()),
        paidAt: null,
      })
    })

    const stats = await getDashboardStats()
    const db = readDb()
    const expectedUnpaid = Number(
      db.fines
        .filter((f) => f.status === 'UNPAID')
        .reduce((sum, f) => sum + Number(f.amount || 0), 0)
        .toFixed(2),
    )

    expect(stats.outstandingFines).toBe(expectedUnpaid)
    expect(stats.overdueLoans).toBe(
      db.loans.filter((l) => l.status === 'ACTIVE' && l.dueDate < today()).length,
    )
    // due-today loan is active but not overdue
    expect(db.loans.some((l) => l.dueDate === today() && l.status === 'ACTIVE')).toBe(true)
  })
})

describe('dashboardService updates after mutations', () => {
  it('updates after book/copy/user/loan/request/fine/reservation changes', async () => {
    signIn('ADMIN')
    const before = await getDashboardStats()

    mutate((draft) => {
      booksRepository.insert(draft, {
        title: 'Dashboard Test Book',
        author: 'Tester',
        isbn: '9780000000999',
        categoryId: draft.categories[0].id,
        publicationYear: 2024,
        totalCopies: 0,
      })
      const book = draft.books[draft.books.length - 1]
      bookCopiesRepository.insert(draft, {
        bookId: book.id,
        copyCode: 'DASH-001',
        status: 'AVAILABLE',
      })
      usersRepository.insert(draft, {
        fullName: 'Dash Member',
        email: 'dash.member@example.com',
        role: 'MEMBER',
        passwordHash: 'a'.repeat(64),
        passwordSalt: 'b'.repeat(32),
        passwordIterations: 100000,
        active: true,
        createdAt: toLocalDateTime(new Date()),
      })
      usersRepository.insert(draft, {
        fullName: 'Dash Librarian',
        email: 'dash.librarian@example.com',
        role: 'LIBRARIAN',
        passwordHash: 'c'.repeat(64),
        passwordSalt: 'd'.repeat(32),
        passwordIterations: 100000,
        active: true,
        createdAt: toLocalDateTime(new Date()),
      })
    })

    const afterCreate = await getDashboardStats()
    expect(afterCreate.totalBooks).toBe(before.totalBooks + 1)
    expect(afterCreate.totalBookCopies).toBe(before.totalBookCopies + 1)
    expect(afterCreate.availableCopies).toBe(before.availableCopies + 1)
    expect(afterCreate.totalStudents).toBe(before.totalStudents + 1)
    expect(afterCreate.totalLibrarians).toBe(before.totalLibrarians + 1)

    // create a request as member then approve as staff (approval creates loan, updates copy/request)
    signIn('MEMBER')
    const dbBeforeRequest = readDb()
    const requestBook = dbBeforeRequest.books.find((b) =>
      dbBeforeRequest.bookCopies.some((c) => c.bookId === b.id && c.status === 'AVAILABLE'),
    )
    await bookRequestService.createBookRequest({ bookId: requestBook.id })
    signIn('ADMIN')
    const afterRequest = await getDashboardStats()
    expect(afterRequest.pendingRequests).toBe(afterCreate.pendingRequests + 1)

    const pending = readDb().bookRequests.find(
      (r) => r.status === 'PENDING' && r.userId === 3 && r.bookId === requestBook.id,
    )
    const approved = await bookRequestService.approveBookRequest(pending.id)
    const afterApprove = await getDashboardStats()
    expect(afterApprove.pendingRequests).toBe(afterCreate.pendingRequests)
    expect(afterApprove.activeLoans).toBe(afterCreate.activeLoans + 1)
    expect(afterApprove.borrowedCopies).toBe(afterCreate.borrowedCopies + 1)
    expect(afterApprove.availableCopies).toBe(afterCreate.availableCopies - 1) // one copy issued by approval

    // make loan overdue then return to create fine
    mutate((draft) => {
      const loan = draft.loans.find((l) => l.id === approved.loanId)
      loan.dueDate = toDateOnly(addDays(new Date(), -2))
      loan.issueDate = toDateOnly(addDays(new Date(), -20))
    })
    const afterOverdue = await getDashboardStats()
    expect(afterOverdue.overdueLoans).toBe(afterCreate.overdueLoans + 1)

    const returned = await loanService.returnLoan(approved.loanId)
    expect(returned.fine).not.toBeNull()
    const afterReturn = await getDashboardStats()
    expect(afterReturn.activeLoans).toBe(afterCreate.activeLoans)
    expect(afterReturn.overdueLoans).toBe(afterCreate.overdueLoans)
    expect(afterReturn.borrowedCopies).toBe(afterCreate.borrowedCopies)
    expect(afterReturn.outstandingFines).toBeGreaterThan(afterCreate.outstandingFines)

    await fineService.payFine(returned.fine.id)
    const afterPay = await getDashboardStats()
    expect(afterPay.outstandingFines).toBe(afterCreate.outstandingFines)

    // reservation lifecycle (not in dashboard stats but should not break stats)
    signIn('MEMBER')
    const reservableBook = readDb().books.find(
      (b) => !readDb().reservations.some((r) => r.userId === 3 && r.bookId === b.id && ['WAITING', 'READY_FOR_PICKUP'].includes(r.status)),
    )
    const reservation = await reservationService.createReservation({ bookId: reservableBook.id })
    await reservationService.cancelReservation(reservation.id)
    signIn('ADMIN')
    const afterReservation = await getDashboardStats()
    expect(afterReservation).toMatchObject({
      totalBooks: afterPay.totalBooks,
      totalBookCopies: afterPay.totalBookCopies,
      activeLoans: afterPay.activeLoans,
      outstandingFines: afterPay.outstandingFines,
    })
  })
})


