import { formatLabel } from '../../utils/format.js'

const toneByStatus = {
  // Loan
  ACTIVE: 'info',
  OVERDUE: 'danger',
  RETURNED: 'muted',
  // Reservation
  WAITING: 'info',
  READY_FOR_PICKUP: 'success',
  FULFILLED: 'success',
  CANCELLED: 'muted',
  EXPIRED: 'danger',
  // Fine
  UNPAID: 'danger',
  PAID: 'success',
  WAIVED: 'muted',
  // Book request
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  // Book copy
  AVAILABLE: 'success',
  LOANED: 'info',
  RESERVED: 'warning',
  MAINTENANCE: 'warning',
  LOST: 'danger',
}

function StatusBadge({ status, label }) {
  if (!status) return <span className="badge badge-muted">—</span>
  const tone = toneByStatus[status] ?? 'muted'
  return <span className={`badge badge-${tone}`}>{label ?? formatLabel(status)}</span>
}

export default StatusBadge
