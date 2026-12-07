import { requireDatabase, requireStaff } from './support.js'
import { roundMoney, sumMoney } from '../lib/money.js'
import { isAfterDateOnly, toDateOnly } from '../lib/clock.js'

/**
 * Local dashboard statistics service.
 *
 * Mirrors the original `DashboardService.stats()` / `DashboardStatsResponse`.
 * Read-only and side-effect free. Staff-only (admin/librarian) like the backend
 * security rule for GET /api/v1/dashboard/stats.
 */

function countBy(db, collection, field, value) {
  return db[collection].filter((record) => record?.[field] === value).length
}

export async function getDashboardStats() {
  requireStaff()
  const db = requireDatabase()
  const today = toDateOnly(new Date())

  const activeLoans = db.loans.filter((loan) => loan.status === 'ACTIVE').length
  const overdueLoans = db.loans.filter(
    (loan) => loan.status === 'ACTIVE' && isAfterDateOnly(today, loan.dueDate),
  ).length

  const unpaidFineAmounts = db.fines
    .filter((fine) => fine.status === 'UNPAID')
    .map((fine) => fine.amount)

  return {
    totalBooks: db.books.length,
    totalBookCopies: db.bookCopies.length,
    availableCopies: countBy(db, 'bookCopies', 'status', 'AVAILABLE'),
    borrowedCopies: countBy(db, 'bookCopies', 'status', 'LOANED'),
    totalStudents: countBy(db, 'users', 'role', 'MEMBER'),
    totalLibrarians: countBy(db, 'users', 'role', 'LIBRARIAN'),
    pendingRequests: countBy(db, 'bookRequests', 'status', 'PENDING'),
    activeLoans,
    overdueLoans,
    outstandingFines: roundMoney(sumMoney(unpaidFineAmounts)),
  }
}
