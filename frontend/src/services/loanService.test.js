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
import { addDays, isAfterDateOnly, toDateOnly } from '../lib/clock.js'
import { loansRepository } from '../repositories/loans.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as loanService from './loanService.js'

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
  return toDateOnly(addDays(today(), loanService.DEFAULT_LOAN_DURATION_DAYS))
}

function availableCopy() {
  return readDb().bookCopies.find((copy) => copy.status === 'AVAILABLE')
}

function activeMember() {
  return readDb().users.find((user) => user.role === 'MEMBER' && user.active)
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('loanService issue permissions and validation', () => {
  it('requires a staff session to issue and list loans', async () => {
    await expect(
      loanService.issueLoan({ userId: 3, bookCopyId: 1 }),
    ).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(loanService.listLoans()).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(loanService.listOverdueLoans()).rejects.toBeInstanceOf(UnauthorizedError)

    signIn('MEMBER')
    await expect(
      loanService.issueLoan({ userId: 3, bookCopyId: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(loanService.listLoans()).rejects.toBeInstanceOf(ForbiddenError)
    await expect(loanService.listOverdueLoans()).rejects.toBeInstanceOf(ForbiddenError)

    // Member-only reads still work with an authenticated session.
    await expect(loanService.listMyLoans({ size: 5 })).resolves.toMatchObject({
      content: expect.any(Array),
    })
  })

  it('issues an available copy, sets the default due date, and marks the copy LOANED', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()
    const loansBefore = readDb().loans.length

    const loan = await loanService.issueLoan({
      userId: member.id,
      bookCopyId: copy.id,
    })

    expect(loan).toMatchObject({
      userId: member.id,
      userFullName: member.fullName,
      bookCopyId: copy.id,
      copyCode: copy.copyCode,
      bookId: copy.bookId,
      status: 'ACTIVE',
      returnDate: null,
      overdue: false,
      daysOverdue: 0,
      version: 0,
    })
    expect(loan.issueDate).toBe(today())
    expect(loan.dueDate).toBe(defaultDueDate())
    expect(loan.id).toEqual(expect.any(Number))

    const db = readDb()
    expect(db.loans).toHaveLength(loansBefore + 1)
    expect(db.bookCopies.find((candidate) => candidate.id === copy.id).status).toBe('LOANED')
    expect(db.loans.find((candidate) => candidate.id === loan.id)).toMatchObject({
      userId: member.id,
      bookCopyId: copy.id,
      status: 'ACTIVE',
    })
  })

  it('honours an explicit due date after the issue date', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()
    const dueDate = toDateOnly(addDays(today(), 7))

    const loan = await loanService.issueLoan({
      userId: member.id,
      bookCopyId: copy.id,
      dueDate,
    })

    expect(loan.dueDate).toBe(dueDate)
  })

  it('rejects a due date that is not after the issue date without changing state', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()
    const before = readDb()

    await expect(
      loanService.issueLoan({
        userId: member.id,
        bookCopyId: copy.id,
        dueDate: today(),
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Due date must be after the issue date',
    })

    const after = readDb()
    expect(after.bookCopies.find((candidate) => candidate.id === copy.id).status).toBe(
      'AVAILABLE',
    )
    expect(after.loans).toHaveLength(before.loans.length)
  })

  it('rejects inactive borrowers, unknown users, unknown copies, and unavailable copies', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()

    mutate((draft) => {
      const user = draft.users.find((candidate) => candidate.id === member.id)
      user.active = false
    })
    await expect(
      loanService.issueLoan({ userId: member.id, bookCopyId: copy.id }),
    ).rejects.toMatchObject({
      status: 409,
      message: `User ${member.id} is inactive and cannot borrow`,
    })

    await expect(
      loanService.issueLoan({ userId: 999999, bookCopyId: copy.id }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'User not found with id 999999',
    })
    // `@NotNull` (not `@Positive`) on the backend means 0 reaches the lookup.
    await expect(
      loanService.issueLoan({ userId: 0, bookCopyId: copy.id }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'User not found with id 0',
    })

    // Use a still-active member for the remaining checks: the backend validates
    // the borrower first, so reusing the deactivated member would mask the copy
    // errors below.
    const otherMember = readDb().users.find(
      (candidate) =>
        candidate.role === 'MEMBER' && candidate.active && candidate.id !== member.id,
    )
    await expect(
      loanService.issueLoan({ userId: otherMember.id, bookCopyId: 999999 }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Book copy not found with id 999999',
    })

    const maintenance = readDb().bookCopies.find(
      (candidate) => candidate.status === 'MAINTENANCE',
    )
    expect(maintenance).toBeTruthy()
    await expect(
      loanService.issueLoan({ userId: otherMember.id, bookCopyId: maintenance.id }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book copy ${maintenance.id} is not available for loan (status: MAINTENANCE)`,
    })
  })

  it('rejects a copy that already has an active loan', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()

    mutate((draft) => {
      loansRepository.insert(draft, {
        userId: member.id,
        bookCopyId: copy.id,
        issueDate: today(),
        dueDate: defaultDueDate(),
        status: 'ACTIVE',
        createdAt: '2026-12-05T09:00:00.000',
      })
    })

    await expect(
      loanService.issueLoan({ userId: member.id, bookCopyId: copy.id }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book copy ${copy.id} already has an active loan`,
    })
    expect(readDb().bookCopies.find((candidate) => candidate.id === copy.id).status).toBe(
      'AVAILABLE',
    )
  })

  it('validates the issue payload before touching storage', async () => {
    signIn('LIBRARIAN')

    await expect(loanService.issueLoan({})).rejects.toBeInstanceOf(ValidationError)
    await expect(loanService.issueLoan({ userId: 'abc', bookCopyId: 1 })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(
      loanService.issueLoan({ userId: 3, bookCopyId: 1, dueDate: 'not-a-date' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('loanService reads', () => {
  it('lists loans with computed overdue state, filters, and pagination', async () => {
    signIn('LIBRARIAN')
    const db = readDb()
    const overdueNow = db.loans.filter(
      (loan) => loan.status === 'ACTIVE' && isAfterDateOnly(today(), loan.dueDate),
    )

    const all = await loanService.listLoans({ size: 100 })
    expect(all.totalElements).toBe(db.loans.length)
    expect(all.content[0]).not.toHaveProperty('password')

    const firstPage = await loanService.listLoans({ page: 0, size: 5, sort: 'id,desc' })
    expect(firstPage.content).toHaveLength(5)
    expect(firstPage.first).toBe(true)
    expect(firstPage.content.map((loan) => loan.id)).toEqual(
      [...db.loans].map((loan) => loan.id).sort((a, b) => b - a).slice(0, 5),
    )

    const overdue = await loanService.listLoans({ status: 'OVERDUE', size: 100 })
    expect(overdue.totalElements).toBe(overdueNow.length)
    expect(overdue.content.every((loan) => loan.overdue === true)).toBe(true)
    expect(overdue.content.every((loan) => loan.daysOverdue > 0)).toBe(true)

    const active = await loanService.listLoans({ status: 'ACTIVE', size: 100 })
    expect(active.totalElements).toBe(
      db.loans.filter((loan) => loan.status === 'ACTIVE').length,
    )

    const memberId = db.loans[0].userId
    const byMember = await loanService.listLoans({ userId: memberId, size: 100 })
    expect(byMember.content.every((loan) => loan.userId === memberId)).toBe(true)

    const overduePage = await loanService.listOverdueLoans({ size: 100 })
    expect(overduePage.totalElements).toBe(overdueNow.length)
    expect(overduePage.content.every((loan) => loan.status === 'ACTIVE')).toBe(true)
  })

  it('lists only the member own loans and enforces ownership on details', async () => {
    signIn('MEMBER')
    const db = readDb()
    const ownLoans = db.loans.filter((loan) => loan.userId === 3)
    expect(ownLoans.length).toBeGreaterThan(0)

    const mine = await loanService.listMyLoans({ size: 100 })
    expect(mine.totalElements).toBe(ownLoans.length)
    expect(mine.content.every((loan) => loan.userId === 3)).toBe(true)

    const own = await loanService.getLoan(ownLoans[0].id)
    expect(own.id).toBe(ownLoans[0].id)

    const other = db.loans.find((loan) => loan.userId !== 3)
    await expect(loanService.getLoan(other.id)).rejects.toBeInstanceOf(NotFoundError)

    signIn('LIBRARIAN')
    await expect(loanService.getLoan(other.id)).resolves.toMatchObject({ id: other.id })
  })

  it('returns 404 for a missing loan and 400 for invalid filters', async () => {
    signIn('LIBRARIAN')
    await expect(loanService.getLoan(999999)).rejects.toMatchObject({
      status: 404,
      message: 'Loan not found with id 999999',
    })
    await expect(loanService.listLoans({ status: 'LOST' })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(loanService.listLoans({ userId: 'abc' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })
})

describe('loanService persistence', () => {
  it('keeps the issued loan and copy status after a fresh read', async () => {
    signIn('LIBRARIAN')
    const copy = availableCopy()
    const member = activeMember()

    const issued = await loanService.issueLoan({
      userId: member.id,
      bookCopyId: copy.id,
    })

    const reloaded = readDb()
    expect(reloaded.loans.find((loan) => loan.id === issued.id)).toBeTruthy()
    expect(reloaded.bookCopies.find((candidate) => candidate.id === copy.id).status).toBe(
      'LOANED',
    )

    const fetched = await loanService.getLoan(issued.id)
    expect(fetched).toMatchObject({ id: issued.id, bookCopyId: copy.id, status: 'ACTIVE' })
  })
})
