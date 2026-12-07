import { beforeEach, describe, expect, it } from 'vitest'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { addDays, toDateOnly, toLocalDateTime } from '../lib/clock.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as loanService from './loanService.js'
import * as fineService from './fineService.js'
import { loansRepository } from '../repositories/loans.js'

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

function insertActiveLoan({ userId = 3, daysAgoDue = -7 } = {}) {
  let loanId
  mutate((draft) => {
    const copy = draft.bookCopies.find((candidate) => candidate.status === 'AVAILABLE')
    if (!copy) throw new Error('no available copy')
    copy.status = 'LOANED'
    const issueDate = toDateOnly(addDays(new Date(), -14))
    const dueDate = toDateOnly(addDays(new Date(), daysAgoDue))
    const loan = loansRepository.insert(draft, {
      userId,
      bookCopyId: copy.id,
      issueDate,
      dueDate,
      returnDate: null,
      status: 'ACTIVE',
      createdAt: toLocalDateTime(new Date()),
    })
    loanId = loan.id
  })
  return loanId
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('loanService returns', () => {
  it('requires staff to return a loan', async () => {
    const loanId = insertActiveLoan()
    await expect(loanService.returnLoan(loanId)).rejects.toBeInstanceOf(UnauthorizedError)
    signIn('MEMBER')
    await expect(loanService.returnLoan(loanId)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('returns an on-time loan: marks RETURNED, frees copy, and creates no fine', async () => {
    signIn('LIBRARIAN')
    const loanId = insertActiveLoan({ daysAgoDue: 5 })
    const before = readDb()
    const loan = before.loans.find((l) => l.id === loanId)
    const copyId = loan.bookCopyId

    const result = await loanService.returnLoan(loanId)

    expect(result.fine).toBeNull()
    expect(result.loan).toMatchObject({
      id: loanId,
      status: 'RETURNED',
      returnDate: today(),
      overdue: false,
      daysOverdue: 0,
    })

    const db = readDb()
    expect(db.loans.find((l) => l.id === loanId)).toMatchObject({
      status: 'RETURNED',
      returnDate: today(),
    })
    expect(db.bookCopies.find((c) => c.id === copyId).status).toBe('AVAILABLE')
    expect(db.fines.find((f) => f.loanId === loanId)).toBeUndefined()
  })

  it('returns an overdue loan and assesses fine as whole days * 0.50 (HALF_UP 2dp)', async () => {
    signIn('LIBRARIAN')
    // due 3 days ago
    const loanId = insertActiveLoan({ daysAgoDue: -3 })
    const result = await loanService.returnLoan(loanId)

    expect(result.fine).toMatchObject({
      loanId,
      userId: 3,
      amount: 1.5,
      status: 'UNPAID',
      paidAt: null,
    })
    expect(result.loan.status).toBe('RETURNED')
    expect(readDb().fines.filter((f) => f.loanId === loanId)).toHaveLength(1)
  })

  it('uses whole overdue days (dueDate strictly before today) and rounds HALF_UP', async () => {
    signIn('LIBRARIAN')
    // 1 day overdue
    const loanId = insertActiveLoan({ daysAgoDue: -1 })
    const result = await loanService.returnLoan(loanId)
    expect(result.fine.amount).toBe(0.5)

    // 0 days overdue (due today) -> no fine
    const loanId2 = insertActiveLoan({ daysAgoDue: 0 })
    const result2 = await loanService.returnLoan(loanId2)
    expect(result2.fine).toBeNull()
  })

  it('rejects returning a missing or already returned loan', async () => {
    signIn('LIBRARIAN')
    await expect(loanService.returnLoan(999999)).rejects.toMatchObject({
      status: 404,
      message: 'Loan not found with id 999999',
    })

    const loanId = insertActiveLoan({ daysAgoDue: 2 })
    await loanService.returnLoan(loanId)
    await expect(loanService.returnLoan(loanId)).rejects.toMatchObject({
      status: 409,
      message: `Loan ${loanId} has already been returned`,
    })
  })

  it('is atomic: a failing return leaves loan/copy/fines unchanged', async () => {
    signIn('LIBRARIAN')
    const loanId = insertActiveLoan({ daysAgoDue: -2 })
    // force a conflict by marking returned in a separate committed write
    mutate((draft) => {
      draft.loans.find((l) => l.id === loanId).status = 'RETURNED'
      draft.loans.find((l) => l.id === loanId).returnDate = today()
    })

    const snapshot = readDb()
    await expect(loanService.returnLoan(loanId)).rejects.toMatchObject({
      status: 409,
      message: `Loan ${loanId} has already been returned`,
    })
    const after = readDb()
    expect(after.loans.find((l) => l.id === loanId)).toEqual(snapshot.loans.find((l) => l.id === loanId))
    expect(after.bookCopies).toEqual(snapshot.bookCopies)
    expect(after.fines).toEqual(snapshot.fines)
  })

  it('refreshes an existing UNPAID fine amount on return but does not overwrite PAID/WAIVED', async () => {
    signIn('LIBRARIAN')
    const loanId = insertActiveLoan({ daysAgoDue: -2 })
    // pre-create an UNPAID fine with wrong amount
    mutate((draft) => {
      draft.fines.push({
        id: 999001,
        version: 0,
        loanId,
        amount: 9.99,
        status: 'UNPAID',
        assessedAt: toLocalDateTime(new Date()),
        paidAt: null,
      })
      draft.counters.fine = Math.max(draft.counters.fine ?? 0, 999001)
    })

    const result = await loanService.returnLoan(loanId)
    expect(result.fine).toMatchObject({ loanId, amount: 1.0, status: 'UNPAID' })
    const fines = readDb().fines.filter((f) => f.loanId === loanId)
    expect(fines).toHaveLength(1)
    expect(fines[0].amount).toBe(1.0)

    // Now a PAID fine should not be overwritten: create a fresh overdue loan with PAID fine
    const loanId2 = insertActiveLoan({ daysAgoDue: -5 })
    mutate((draft) => {
      draft.fines.push({
        id: 999002,
        version: 0,
        loanId: loanId2,
        amount: 99,
        status: 'PAID',
        assessedAt: toLocalDateTime(new Date()),
        paidAt: toLocalDateTime(new Date()),
      })
      draft.counters.fine = Math.max(draft.counters.fine ?? 0, 999002)
    })
    const result2 = await loanService.returnLoan(loanId2)
    expect(result2.fine).toMatchObject({ loanId: loanId2, amount: 99, status: 'PAID' })
  })
})

describe('fineService', () => {
  it('lists only own fines for members and enforces ownership on get', async () => {
    signIn('MEMBER')
    const db = readDb()
    const ownFine = db.fines.find((fine) => {
      const loan = db.loans.find((l) => l.id === fine.loanId)
      return loan?.userId === 3
    })
    const otherFine = db.fines.find((fine) => {
      const loan = db.loans.find((l) => l.id === fine.loanId)
      return loan?.userId !== 3
    })
    expect(ownFine).toBeTruthy()
    expect(otherFine).toBeTruthy()

    const mine = await fineService.listMyFines({ size: 100 })
    expect(mine.content.every((fine) => fine.userId === 3)).toBe(true)
    await expect(fineService.getFine(ownFine.id)).resolves.toMatchObject({ id: ownFine.id })
    await expect(fineService.getFine(otherFine.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('supports staff listing/filtering and pay/waive transitions only from UNPAID', async () => {
    signIn('LIBRARIAN')
    const db = readDb()
    const unpaid = db.fines.find((f) => f.status === 'UNPAID')
    expect(unpaid).toBeTruthy()

    const all = await fineService.listFines({ size: 100 })
    expect(all.totalElements).toBe(db.fines.length)

    const paid = await fineService.payFine(unpaid.id)
    expect(paid).toMatchObject({ id: unpaid.id, status: 'PAID' })
    expect(typeof paid.paidAt).toBe('string')
    expect(readDb().fines.find((f) => f.id === unpaid.id).status).toBe('PAID')

    await expect(fineService.payFine(unpaid.id)).rejects.toMatchObject({
      status: 409,
      message: `Fine ${unpaid.id} cannot be paid from status PAID`,
    })
    await expect(fineService.waiveFine(unpaid.id)).rejects.toMatchObject({
      status: 409,
      message: `Fine ${unpaid.id} cannot be waived from status PAID`,
    })

    const another = readDb().fines.find((f) => f.status === 'UNPAID')
    const waived = await fineService.waiveFine(another.id)
    expect(waived.status).toBe('WAIVED')
    expect(waived.paidAt).toBeNull()
  })

  it('rejects invalid fine status filter', async () => {
    signIn('LIBRARIAN')
    await expect(fineService.listFines({ status: 'BAD' })).rejects.toBeInstanceOf(ValidationError)
  })
})
