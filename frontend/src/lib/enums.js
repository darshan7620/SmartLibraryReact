/** Enum values mirrored from `backend/src/main/java/com/smartlibrary/enums`. */

export const ROLES = ['MEMBER', 'LIBRARIAN', 'ADMIN']
export const BOOK_COPY_STATUSES = ['AVAILABLE', 'LOANED', 'RESERVED', 'MAINTENANCE', 'LOST']
export const LOAN_STATUSES = ['ACTIVE', 'RETURNED', 'OVERDUE']
export const FINE_STATUSES = ['UNPAID', 'PAID', 'WAIVED']
export const RESERVATION_STATUSES = [
  'WAITING',
  'READY_FOR_PICKUP',
  'FULFILLED',
  'CANCELLED',
  'EXPIRED',
]
export const BOOK_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED']

export const ACTIVE_RESERVATION_STATUSES = ['WAITING', 'READY_FOR_PICKUP']
export const TERMINAL_FINE_STATUSES = ['PAID', 'WAIVED']
