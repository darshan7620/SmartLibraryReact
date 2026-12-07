import { useState } from 'react'
import { listMyLoans } from '../../api/loans.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { formatDate } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'RETURNED', label: 'Returned' },
]

const columns = [
  {
    key: 'bookTitle',
    header: 'Book',
    render: (loan) => (
      <div className="cell-stack">
        <span className="cell-strong">{loan.bookTitle}</span>
        <span className="cell-sub">{loan.copyCode}</span>
      </div>
    ),
  },
  { key: 'issueDate', header: 'Issued', render: (loan) => formatDate(loan.issueDate) },
  { key: 'dueDate', header: 'Due', render: (loan) => formatDate(loan.dueDate) },
  {
    key: 'status',
    header: 'Status',
    render: (loan) => (
      <div className="cell-stack">
        <StatusBadge status={loan.overdue ? 'OVERDUE' : loan.status} />
        {loan.overdue && loan.daysOverdue > 0 ? (
          <span className="cell-sub">{loan.daysOverdue} day(s) overdue</span>
        ) : null}
      </div>
    ),
  },
  {
    key: 'returnDate',
    header: 'Returned',
    render: (loan) => (loan.returnDate ? formatDate(loan.returnDate) : '—'),
  },
]

function MyLoansPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)

  const { data, loading, error, reload } = useApiResource(
    () => listMyLoans({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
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
        title="My Loans"
        subtitle="Every copy you have borrowed, with due dates and status."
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

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading loans…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No loans yet"
          emptyMessage="Once you borrow a book it will appear here."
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

export default MyLoansPage
