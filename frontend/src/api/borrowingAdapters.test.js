import { beforeEach, describe, expect, it } from 'vitest'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import * as bookRequestsApi from './bookRequests.js'
import * as loansApi from './loans.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

function signIn(role = 'LIBRARIAN') {
  saveSession({
    token: 'test-token',
    user: {
      id: role === 'ADMIN' ? 15 : role === 'LIBRARIAN' ? 1 : 3,
      fullName: `Test ${role}`,
      email: `test.${role.toLowerCase()}@example.com`,
      role,
      active: true,
    },
  })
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

describe('book-request adapters', () => {
  it('return PageResponse shapes without password fields', async () => {
    signIn()
    const page = await bookRequestsApi.listBookRequests({
      page: 0,
      size: 5,
      sort: 'id,desc',
    })

    expect(page).toMatchObject({
      page: 0,
      size: 5,
      totalElements: readDb().bookRequests.length,
      first: true,
    })
    expect(page.content).toHaveLength(5)
    expect(page.content[0]).not.toHaveProperty('password')
    expect(page.content[0]).not.toHaveProperty('passwordHash')
  })

  it('expose 401 and 403 envelopes for protected endpoints', async () => {
    await expect(bookRequestsApi.listBookRequests({})).rejects.toMatchObject({
      status: 401,
      response: { status: 401, data: { message: 'Authentication required' } },
    })
    await expect(loansApi.listLoans({})).rejects.toMatchObject({ status: 401 })

    signIn('MEMBER')
    await expect(bookRequestsApi.listBookRequests({})).rejects.toMatchObject({
      status: 403,
      response: { status: 403, data: { message: 'Access denied' } },
    })
    await expect(loansApi.listOverdueLoans({})).rejects.toMatchObject({ status: 403 })
  })

  it('create a request through the adapter and report duplicates as 409', async () => {
    signIn('MEMBER')
    const db = readDb()
    const book = db.books.find(
      (candidate) =>
        !db.bookRequests.some(
          (request) =>
            request.userId === 3 &&
            request.bookId === candidate.id &&
            request.status === 'PENDING',
        ),
    )

    const created = await bookRequestsApi.createBookRequest({ bookId: book.id })
    expect(created).toMatchObject({
      userId: 3,
      bookId: book.id,
      status: 'PENDING',
      loanId: null,
    })

    await expect(
      bookRequestsApi.createBookRequest({ bookId: book.id }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        status: 409,
        data: {
          message: `You already have a pending request for book ${book.id}`,
          path: '/api/v1/book-requests',
        },
      },
    })
  })

  it('approve a request through the adapter with an atomic loan', async () => {
    signIn()
    const request = pendingWithAvailableCopy()
    const loansBefore = readDb().loans.length

    const approved = await bookRequestsApi.approveBookRequest(request.id)
    expect(approved).toMatchObject({
      id: request.id,
      status: 'APPROVED',
      loanStatus: 'ACTIVE',
    })

    const db = readDb()
    expect(db.loans).toHaveLength(loansBefore + 1)
    expect(
      db.bookCopies.find(
        (copy) => copy.id === db.loans.find((loan) => loan.id === approved.loanId).bookCopyId,
      ).status,
    ).toBe('LOANED')
  })

  it('reject a request through the adapter and surface a 409 on invalid state', async () => {
    signIn()
    const request = readDb().bookRequests.find((candidate) => candidate.status === 'PENDING')

    const rejected = await bookRequestsApi.rejectBookRequest(request.id, {
      note: 'Not available',
    })
    expect(rejected).toMatchObject({ status: 'REJECTED', decisionNote: 'Not available' })

    await expect(
      bookRequestsApi.rejectBookRequest(request.id, { note: 'again' }),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('surface the no-available-copy conflict envelope', async () => {
    signIn()
    const request = pendingWithAvailableCopy()
    mutate((draft) => {
      for (const copy of draft.bookCopies.filter(
        (candidate) => candidate.bookId === request.bookId,
      )) {
        bookCopiesRepository.update(draft, copy.id, { status: 'MAINTENANCE' })
      }
    })

    await expect(bookRequestsApi.approveBookRequest(request.id)).rejects.toMatchObject({
      status: 409,
      response: {
        status: 409,
        data: { message: expect.stringContaining('are currently available for approval') },
      },
    })
  })
})

describe('loan adapters', () => {
  it('issue a copy through the adapter and return the backend response shape', async () => {
    signIn()
    const db = readDb()
    const copy = db.bookCopies.find((candidate) => candidate.status === 'AVAILABLE')
    const member = db.users.find((candidate) => candidate.role === 'MEMBER' && candidate.active)

    const loan = await loansApi.issueLoan({ userId: member.id, bookCopyId: copy.id })

    expect(loan).toMatchObject({
      userId: member.id,
      userFullName: member.fullName,
      bookCopyId: copy.id,
      copyCode: copy.copyCode,
      bookId: copy.bookId,
      status: 'ACTIVE',
      overdue: false,
      daysOverdue: 0,
      version: 0,
    })
    expect(loan).not.toHaveProperty('password')
    expect(readDb().bookCopies.find((candidate) => candidate.id === copy.id).status).toBe(
      'LOANED',
    )
  })

  it('list the member own loans and expose a 404 envelope for a missing loan', async () => {
    signIn('MEMBER')
    const mine = await loansApi.listMyLoans({ size: 100 })
    expect(mine.totalElements).toBe(readDb().loans.filter((loan) => loan.userId === 3).length)
    expect(mine.content.every((loan) => loan.userId === 3)).toBe(true)

    await expect(loansApi.getLoan(999999)).rejects.toMatchObject({
      status: 404,
      response: {
        status: 404,
        data: { message: 'Loan not found with id 999999' },
      },
    })
  })

  it('list overdue loans with computed days overdue', async () => {
    signIn()
    const overdue = await loansApi.listOverdueLoans({ size: 100 })
    expect(overdue.totalElements).toBeGreaterThan(0)
    expect(overdue.content.every((loan) => loan.overdue === true)).toBe(true)
    expect(overdue.content.every((loan) => loan.daysOverdue > 0)).toBe(true)
  })
})
