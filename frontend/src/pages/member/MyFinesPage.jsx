import { useState } from 'react'
import { listMyFines } from '../../api/fines.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { formatCurrency, formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'WAIVED', label: 'Waived' },
]

const columns = [
  {
    key: 'amount',
    header: 'Amount',
    render: (fine) => <span className="cell-strong">{formatCurrency(fine.amount)}</span>,
  },
  { key: 'status', header: 'Status', render: (fine) => <StatusBadge status={fine.status} /> },
  { key: 'loanId', header: 'Loan', render: (fine) => `#${fine.loanId}` },
  { key: 'assessedAt', header: 'Assessed', render: (fine) => formatDateTime(fine.assessedAt) },
  {
    key: 'paidAt',
    header: 'Settled',
    render: (fine) => (fine.paidAt ? formatDateTime(fine.paidAt) : '—'),
  },
]

function MyFinesPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)

  const { data, loading, error, reload } = useApiResource(
    () => listMyFines({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  return (
    <>
      <PageHeader
        eyebrow="My Library"
        title="My Fines"
        subtitle="Overdue fines assessed on your returns. Payment is handled at the desk."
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

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading fines…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No fines"
          emptyMessage="You have no fines on record. Keep returning on time!"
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

export default MyFinesPage
