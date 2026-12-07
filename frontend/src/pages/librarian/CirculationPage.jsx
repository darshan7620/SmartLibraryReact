import { useState } from 'react'
import { issueLoan, returnLoan, listLoans } from '../../api/loans.js'
import { listUsers } from '../../api/users.js'
import { listBookCopies } from '../../api/bookCopies.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage } from '../../utils/errors.js'
import { formatCurrency, formatDate } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import Alert from '../../components/ui/Alert.jsx'
import Spinner from '../../components/ui/Spinner.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'RETURNED', label: 'Returned' },
]

function CirculationPage({ eyebrow = 'Librarian Console' }) {
  const [form, setForm] = useState({ userId: '', bookCopyId: '', dueDate: '' })
  const [issuing, setIssuing] = useState(false)
  const [issueError, setIssueError] = useState(null)
  const [issueSuccess, setIssueSuccess] = useState(null)
  const [status, setStatus] = useState('')
  const [memberFilter, setMemberFilter] = useState('')
  const [page, setPage] = useState(0)
  const [returnTarget, setReturnTarget] = useState(null)
  const [returnResult, setReturnResult] = useState(null)

  const members = useApiResource(
    () => listUsers({ size: 100, sort: 'fullName,asc' }),
    [],
  )
  const copies = useApiResource(
    () => listBookCopies({ status: 'AVAILABLE', size: 100, sort: 'copyCode,asc' }),
    [],
  )
  const loans = useApiResource(
    () =>
      listLoans({
        status: status || undefined,
        userId: memberFilter || undefined,
        page,
        size: 20,
        sort: 'id,desc',
      }),
    [status, memberFilter, page],
  )

  const memberOptions = (members.data?.content ?? []).filter(
    (member) => member.role === 'MEMBER' && member.active,
  )
  const copyOptions = copies.data?.content ?? []

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleIssue(event) {
    event.preventDefault()
    setIssueError(null)
    setIssueSuccess(null)
    if (!form.userId || !form.bookCopyId) {
      setIssueError('Select both a member and an available copy.')
      return
    }
    setIssuing(true)
    try {
      const created = await issueLoan({
        userId: Number(form.userId),
        bookCopyId: Number(form.bookCopyId),
        dueDate: form.dueDate || undefined,
      })
      setIssueSuccess(
        `Issued "${created.bookTitle}" to ${created.userFullName}. Due ${formatDate(created.dueDate)}.`,
      )
      setForm({ userId: '', bookCopyId: '', dueDate: '' })
      await Promise.all([loans.reload(), copies.reload()])
    } catch (err) {
      setIssueError(getErrorMessage(err))
    } finally {
      setIssuing(false)
    }
  }

  async function handleReturn() {
    const response = await returnLoan(returnTarget.id)
    setReturnResult(response)
    await Promise.all([loans.reload(), copies.reload(), members.reload()])
  }

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  function changeMemberFilter(event) {
    setMemberFilter(event.target.value)
    setPage(0)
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
      key: 'actions',
      header: '',
      align: 'right',
      render: (loan) =>
        loan.status === 'ACTIVE' ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setReturnTarget(loan)}
          >
            Return
          </button>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="Circulation"
        subtitle="Issue available copies and record returns."
      />

      {issueSuccess ? (
        <Alert tone="success" onDismiss={() => setIssueSuccess(null)}>
          {issueSuccess}
        </Alert>
      ) : null}
      {returnResult ? (
        <Alert tone={returnResult.fine ? 'info' : 'success'} onDismiss={() => setReturnResult(null)}>
          Returned {returnResult.loan.bookTitle}.
          {returnResult.fine
            ? ` A fine of ${formatCurrency(returnResult.fine.amount)} was assessed.`
            : ' No fine was assessed.'}
        </Alert>
      ) : null}

      <section className="panel">
        <h2 className="subsection-title">Issue a copy</h2>
        {issueError ? <Alert tone="error">{issueError}</Alert> : null}
        <form className="form-grid" onSubmit={handleIssue}>
          <label className="form-field">
            <span className="form-label">Member</span>
            <select
              className="input"
              value={form.userId}
              onChange={(event) => update('userId', event.target.value)}
            >
              <option value="">Select a member…</option>
              {memberOptions.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.fullName} ({member.email})
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Available copy</span>
            <select
              className="input"
              value={form.bookCopyId}
              onChange={(event) => update('bookCopyId', event.target.value)}
            >
              <option value="">Select a copy…</option>
              {copyOptions.map((copy) => (
                <option key={copy.id} value={copy.id}>
                  {copy.copyCode} — {copy.bookTitle}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span className="form-label">Due date (optional)</span>
            <input
              type="date"
              className="input"
              value={form.dueDate}
              onChange={(event) => update('dueDate', event.target.value)}
            />
          </label>

          <div className="form-grid-actions">
            <button type="submit" className="btn btn-primary" disabled={issuing}>
              {issuing ? 'Issuing…' : 'Issue'}
            </button>
          </div>
        </form>
        {members.loading || copies.loading ? <Spinner label="Loading members and copies…" size="sm" /> : null}
        {memberOptions.length === 0 && !members.loading ? (
          <p className="muted-note">No active members found.</p>
        ) : null}
        {copyOptions.length === 0 && !copies.loading ? (
          <p className="muted-note">No available copies to issue.</p>
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="subsection-title">Loans</h2>
          <div className="toolbar">
            <label className="toolbar-field">
              <span className="toolbar-label">Filter by member</span>
              <select className="input" value={memberFilter} onChange={changeMemberFilter}>
                <option value="">All members</option>
                {memberOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            </label>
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
        </div>

        <AsyncSection loading={loans.loading} error={loans.error} onRetry={loans.reload} loadingLabel="Loading loans…">
          <DataTable
            columns={columns}
            rows={loans.data?.content}
            emptyTitle="No loans"
            emptyMessage="Issued copies will appear here."
          />
          {loans.data && loans.data.totalElements > 0 ? (
            <Pagination
              page={loans.data.page}
              totalPages={loans.data.totalPages}
              totalElements={loans.data.totalElements}
              onPageChange={setPage}
            />
          ) : null}
        </AsyncSection>
      </section>

      {returnTarget ? (
        <ConfirmDialog
          title="Return copy"
          message={`Record the return of "${returnTarget.bookTitle}" (${returnTarget.copyCode})?`}
          confirmLabel="Record return"
          onConfirm={handleReturn}
          onClose={() => setReturnTarget(null)}
        />
      ) : null}
    </>
  )
}

export default CirculationPage
