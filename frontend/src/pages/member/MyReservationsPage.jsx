import { useState } from 'react'
import { listMyReservations, cancelReservation } from '../../api/reservations.js'
import { useApiResource } from '../../hooks/useApiResource.js'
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

const activeStatuses = ['WAITING', 'READY_FOR_PICKUP']

function MyReservationsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [target, setTarget] = useState(null)
  const [message, setMessage] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listMyReservations({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  async function handleCancel() {
    await cancelReservation(target.id)
    setMessage('Reservation cancelled.')
    await reload()
  }

  const columns = [
    {
      key: 'bookTitle',
      header: 'Book',
      render: (reservation) => <span className="cell-strong">{reservation.bookTitle}</span>,
    },
    {
      key: 'reservationDate',
      header: 'Reserved',
      render: (reservation) => formatDateTime(reservation.reservationDate),
    },
    {
      key: 'status',
      header: 'Status',
      render: (reservation) => (
        <StatusBadge status={reservation.effectiveStatus || reservation.status} />
      ),
    },
    {
      key: 'queuePosition',
      header: 'Queue',
      render: (reservation) => reservation.queuePosition ?? '—',
    },
    {
      key: 'expiresAt',
      header: 'Hold until',
      render: (reservation) => formatDate(reservation.expiresAt),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (reservation) =>
        activeStatuses.includes(reservation.effectiveStatus || reservation.status) ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setTarget(reservation)}
          >
            Cancel
          </button>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="My Library"
        title="My Reservations"
        subtitle="Titles you are waiting for, with your place in the queue."
      />

      {message ? (
        <Alert tone="success" onDismiss={() => setMessage(null)}>
          {message}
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
          emptyMessage="Reserve a book from the catalogue to see it here."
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

      {target ? (
        <ConfirmDialog
          title="Cancel reservation"
          message={`Cancel your reservation for "${target.bookTitle}"?`}
          confirmLabel="Cancel reservation"
          cancelLabel="Keep it"
          danger
          onConfirm={handleCancel}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </>
  )
}

export default MyReservationsPage
