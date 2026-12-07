import { useState } from 'react'
import {
  listReservations,
  markReservationReady,
  fulfillReservation,
} from '../../api/reservations.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage } from '../../utils/errors.js'
import { formatDate, formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import Alert from '../../components/ui/Alert.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'WAITING', label: 'Waiting' },
  { value: 'READY_FOR_PICKUP', label: 'Ready for pickup' },
  { value: 'FULFILLED', label: 'Fulfilled' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
]

function LibrarianReservationsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [action, setAction] = useState(null)
  const [message, setMessage] = useState(null)
  const [actionError, setActionError] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listReservations({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  async function handleConfirm() {
    setActionError(null)
    try {
      if (action.type === 'ready') {
        await markReservationReady(action.reservation.id)
        setMessage('Reservation marked ready for pickup.')
      } else {
        await fulfillReservation(action.reservation.id)
        setMessage('Reservation fulfilled.')
      }
      await reload()
    } catch (err) {
      setActionError(getErrorMessage(err))
    }
  }

  const columns = [
    {
      key: 'userFullName',
      header: 'Member',
      render: (reservation) => <span className="cell-strong">{reservation.userFullName}</span>,
    },
    { key: 'bookTitle', header: 'Book' },
    {
      key: 'status',
      header: 'Status',
      render: (reservation) => (
        <StatusBadge status={reservation.effectiveStatus || reservation.status} />
      ),
    },
    { key: 'queuePosition', header: 'Queue', render: (reservation) => reservation.queuePosition ?? '—' },
    { key: 'reservationDate', header: 'Reserved', render: (reservation) => formatDateTime(reservation.reservationDate) },
    {
      key: 'expiresAt',
      header: 'Hold until',
      render: (reservation) => (reservation.expiresAt ? formatDate(reservation.expiresAt) : '—'),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (reservation) => {
        const effective = reservation.effectiveStatus || reservation.status
        if (effective === 'WAITING') {
          return (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setAction({ type: 'ready', reservation })}
            >
              Mark ready
            </button>
          )
        }
        if (effective === 'READY_FOR_PICKUP') {
          return (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setAction({ type: 'fulfill', reservation })}
            >
              Fulfill
            </button>
          )
        }
        return null
      },
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Librarian Console"
        title="Reservations"
        subtitle="Manage the reservation queue: mark holds ready and fulfill them."
      />

      {message ? (
        <Alert tone="success" onDismiss={() => setMessage(null)}>
          {message}
        </Alert>
      ) : null}
      {actionError ? (
        <Alert tone="error" onDismiss={() => setActionError(null)}>
          {actionError}
        </Alert>
      ) : null}

      <div className="toolbar">
        <label className="toolbar-field">
          <span className="toolbar-label">Status</span>
          <select className="input" value={status} onChange={changeStatus}>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading reservations…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No reservations"
          emptyMessage="Member reservations will appear here."
        />
        {data && data.totalElements > 0 ? (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={setPage}
          />
        ) : null}
      </AsyncSection>

      {action ? (
        <ConfirmDialog
          title={action.type === 'ready' ? 'Mark ready for pickup' : 'Fulfill reservation'}
          message={
            action.type === 'ready'
              ? `Mark "${action.reservation.bookTitle}" ready for ${action.reservation.userFullName}?`
              : `Fulfill the reservation of "${action.reservation.bookTitle}" for ${action.reservation.userFullName}? The copy should be issued from Circulation.`
          }
          confirmLabel={action.type === 'ready' ? 'Mark ready' : 'Fulfill'}
          onConfirm={handleConfirm}
          onClose={() => setAction(null)}
        />
      ) : null}
    </>
  )
}

export default LibrarianReservationsPage
