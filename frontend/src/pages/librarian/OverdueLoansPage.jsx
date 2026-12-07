import { useState } from 'react'
import { listOverdueLoans, returnLoan } from '../../api/loans.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { formatCurrency, formatDate } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import Alert from '../../components/ui/Alert.jsx'

function OverdueLoansPage({ eyebrow = 'Librarian Console' }) {
  const [page, setPage] = useState(0)
  const [target, setTarget] = useState(null)
  const [result, setResult] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listOverdueLoans({ page, size: 20, sort: 'dueDate,asc' }),
    [page],
  )

  async function handleReturn() {
    const response = await returnLoan(target.id)
    setResult(response)
    await reload()
  }

  const columns = [
    {
      key: 'userFullName',
      header: 'Member',
      render: (loan) => <span className="cell-strong">{loan.userFullName}</span>,
    },
    {
      key: 'bookTitle',
      header: 'Book',
      render: (loan) => (
        <div className="cell-stack">
          <span>{loan.bookTitle}</span>
          <span className="cell-sub">{loan.copyCode}</span>
        </div>
      ),
    },
    { key: 'dueDate', header: 'Due', render: (loan) => formatDate(loan.dueDate) },
    {
      key: 'daysOverdue',
      header: 'Days overdue',
      render: (loan) => <span className="text-danger">{loan.daysOverdue}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (loan) => (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setTarget(loan)}>
          Return
        </button>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="Overdue Loans"
        subtitle="Loans past their due date, oldest first."
      />

      {result ? (
        <Alert tone={result.fine ? 'info' : 'success'} onDismiss={() => setResult(null)}>
          Returned {result.loan.bookTitle}.
          {result.fine
            ? ` A fine of ${formatCurrency(result.fine.amount)} was assessed.`
            : ' No fine was assessed.'}
        </Alert>
      ) : null}

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading overdue loans…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No overdue loans"
          emptyMessage="Every loan is currently on time."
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
          title="Return copy"
          message={`Record the return of "${target.bookTitle}" (${target.copyCode})? An overdue fine will be assessed automatically if applicable.`}
          confirmLabel="Record return"
          onConfirm={handleReturn}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </>
  )
}

export default OverdueLoansPage
