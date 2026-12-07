import { useState } from 'react'
import { listFines, payFine, waiveFine } from '../../api/fines.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage } from '../../utils/errors.js'
import { formatCurrency, formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import Alert from '../../components/ui/Alert.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'WAIVED', label: 'Waived' },
]

function LibrarianFinesPage({ eyebrow = 'Librarian Console' }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [action, setAction] = useState(null)
  const [message, setMessage] = useState(null)
  const [actionError, setActionError] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listFines({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  async function handleConfirm() {
    setActionError(null)
    try {
      if (action.type === 'pay') {
        await payFine(action.fine.id)
        setMessage('Fine marked as paid.')
      } else {
        await waiveFine(action.fine.id)
        setMessage('Fine waived.')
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
      render: (fine) => <span className="cell-strong">{fine.userFullName}</span>,
    },
    { key: 'loanId', header: 'Loan', render: (fine) => `#${fine.loanId}` },
    {
      key: 'amount',
      header: 'Amount',
      render: (fine) => <span className="cell-strong">{formatCurrency(fine.amount)}</span>,
    },
    { key: 'status', header: 'Status', render: (fine) => <StatusBadge status={fine.status} /> },
    { key: 'assessedAt', header: 'Assessed', render: (fine) => formatDateTime(fine.assessedAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (fine) =>
        fine.status === 'UNPAID' ? (
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setAction({ type: 'pay', fine })}
            >
              Mark paid
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setAction({ type: 'waive', fine })}
            >
              Waive
            </button>
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="Fines"
        subtitle="Review fines and record payment or waiver. No payment is processed online."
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

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading fines…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No fines"
          emptyMessage="Fines assessed on late returns will appear here."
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
          title={action.type === 'pay' ? 'Record payment' : 'Waive fine'}
          message={
            action.type === 'pay'
              ? `Record ${formatCurrency(action.fine.amount)} as paid for ${action.fine.userFullName}?`
              : `Waive the ${formatCurrency(action.fine.amount)} fine for ${action.fine.userFullName}?`
          }
          confirmLabel={action.type === 'pay' ? 'Mark paid' : 'Waive'}
          danger={action.type === 'waive'}
          onConfirm={handleConfirm}
          onClose={() => setAction(null)}
        />
      ) : null}
    </>
  )
}

export default LibrarianFinesPage
