import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listMyBookRequests } from '../../api/bookRequests.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { formatDate, formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
]

function MyRequestsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)

  const { data, loading, error, reload } = useApiResource(
    () => listMyBookRequests({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  const columns = [
    {
      key: 'bookTitle',
      header: 'Book',
      render: (request) => (
        <Link to={`/catalog/${request.bookId}`} className="cell-strong">
          {request.bookTitle}
        </Link>
      ),
    },
    {
      key: 'requestedAt',
      header: 'Requested',
      render: (request) => formatDateTime(request.requestedAt),
    },
    {
      key: 'status',
      header: 'Status',
      render: (request) => <StatusBadge status={request.status} />,
    },
    {
      key: 'decidedAt',
      header: 'Decided',
      render: (request) => (request.decidedAt ? formatDateTime(request.decidedAt) : '—'),
    },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (request) => (
        <div className="cell-stack">
          {request.decisionNote ? <span>{request.decisionNote}</span> : null}
          {request.loanId ? (
            <span className="cell-sub">Loan due {formatDate(request.loanDueDate)}</span>
          ) : null}
          {!request.decisionNote && !request.loanId ? <span>—</span> : null}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="My Library"
        title="My Requests"
        subtitle="Titles you have asked the library to borrow, and their outcomes."
      />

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

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading requests…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No requests"
          emptyMessage="Request a book from its details page to see it here."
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
    </>
  )
}

export default MyRequestsPage
