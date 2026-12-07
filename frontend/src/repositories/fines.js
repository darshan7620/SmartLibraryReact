import { createRepository } from './base.js'
import {
  normalizeId,
  requireReference,
  trimOrNull,
} from './helpers.js'
import { FINE_STATUSES } from '../lib/enums.js'
import { roundMoney, sumMoney } from '../lib/money.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    loanId: normalizeId(data.loanId),
    amount: roundMoney(Number(data.amount)),
    status: data.status ?? 'UNPAID',
    assessedAt: trimOrNull(data.assessedAt),
    paidAt: trimOrNull(data.paidAt),
  }
}

function validate(db, fine) {
  const validator = new Validator(fine, 'fine')
  validator
    .requiredId('loanId')
    .requiredNumber('amount', { min: 0 })
    .requiredEnum('status', FINE_STATUSES)
    .requiredDateTime('assessedAt')
    .optionalDateTime('paidAt')
    .throwIfInvalid()

  requireReference(db, 'loans', fine.loanId, 'Loan')
}

export const finesRepository = {
  ...createRepository({
    key: 'fines',
    counter: 'fine',
    entity: 'Fine',
    normalize,
    validate,
  }),

  findByLoanId(db, loanId) {
    const id = Number(loanId)
    return db.fines.filter((fine) => fine.loanId === id)
  },

  findOneByLoanId(db, loanId) {
    return this.findByLoanId(db, loanId)[0] ?? null
  },

  existsByLoanId(db, loanId) {
    return this.findByLoanId(db, loanId).length > 0
  },

  findByStatus(db, status) {
    return db.fines.filter((fine) => fine.status === status)
  },

  findByUserId(db, userId) {
    const id = Number(userId)
    const loanIds = new Set(
      db.loans.filter((loan) => loan.userId === id).map((loan) => loan.id),
    )
    return db.fines.filter((fine) => loanIds.has(fine.loanId))
  },

  findByUserIdAndStatus(db, userId, status) {
    return this.findByUserId(db, userId).filter((fine) => fine.status === status)
  },

  sumUnpaidAmount(db) {
    return sumMoney(
      db.fines.filter((fine) => fine.status === 'UNPAID').map((fine) => fine.amount),
    )
  },

  existsByUserId(db, userId) {
    return this.findByUserId(db, userId).length > 0
  },
}
