import { useState } from 'react'
import {
  listBookRequests,
  approveBookRequest,
  rejectBookRequest,
} from '../../api/bookRequests.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage } from '../../utils/errors.js'
import { formatDate, formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Modal from '../../components/ui/Modal.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import Alert from '../../components/ui/Alert.jsx'
import FormField from '../../components/ui/FormField.jsx'

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
]

/**
 * Staff view of student book requests: approve (which issues an available copy
 * and creates a loan) or reject with an optional note.
 */
function BookRequestsPage({ eyebrow = 'Librarian Console' }) {
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(0)
  const [message, setMessage] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectNote, setRejectNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listBookRequests({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  async function handleApprove() {
    await approveBookRequest(approveTarget.id)
    setMessage(`Approved "${approveTarget.bookTitle}" — a copy was issued.`)
    await reload()
  }

  function openReject(request) {
    setRejectTarget(request)
    setRejectNote('')
    setFormError(null)
  }

  async function handleReject(event) {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      await rejectBookRequest(rejectTarget.id, { note: rejectNote.trim() || null })
      setMessage(`Rejected "${rejectTarget.bookTitle}".`)
      setRejectTarget(null)
      await reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      key: 'userFullName',
      header: 'Requester',
      render: (request) => <span className="cell-strong">{request.userFullName}</span>,
    },
    {
      key: 'bookTitle',
      header: 'Book',
      render: (request) => (
        <div className="cell-stack">
          <span>{request.bookTitle}</span>
          <span className="cell-sub">{request.bookIsbn}</span>
        </div>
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
      render: (request) => (
        <div className="cell-stack">
          <StatusBadge status={request.status} />
          {request.decidedByName ? (
            <span className="cell-sub">by {request.decidedByName}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'decisionNote',
      header: 'Note / Loan',
      render: (request) => (
        <div className="cell-stack">
          {request.decisionNote ? <span>{request.decisionNote}</span> : null}
          {request.loanId ? (
            <span className="cell-sub">Due {formatDate(request.loanDueDate)}</span>
          ) : null}
          {!request.decisionNote && !request.loanId ? <span>—</span> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (request) =>
        request.status === 'PENDING' ? (
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setApproveTarget(request)}
            >
              Approve
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => openReject(request)}
            >
              Reject
            </button>
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="Book Requests"
        subtitle="Review student requests to borrow a title."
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

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading requests…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No requests"
          emptyMessage="Student book requests will appear here."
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

      {approveTarget ? (
        <ConfirmDialog
          title="Approve request"
          message={`Approve "${approveTarget.bookTitle}" for ${approveTarget.userFullName}? An available copy will be issued.`}
          confirmLabel="Approve & issue"
          onConfirm={handleApprove}
          onClose={() => setApproveTarget(null)}
        />
      ) : null}

      {rejectTarget ? (
        <Modal
          title="Reject request"
          onClose={() => setRejectTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setRejectTarget(null)}
                disabled={saving}
              >
                Cancel
              </button>
              <button type="submit" form="reject-form" className="btn btn-danger" disabled={saving}>
                {saving ? 'Rejecting…' : 'Reject'}
              </button>
            </>
          }
        >
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <p className="confirm-message">
            Reject the request for "{rejectTarget.bookTitle}"?
          </p>
          <form id="reject-form" onSubmit={handleReject} noValidate>
            <FormField label="Note (optional)" hint="Shown to the student with the decision.">
              <textarea
                className="input"
                rows={3}
                value={rejectNote}
                onChange={(event) => setRejectNote(event.target.value)}
              />
            </FormField>
          </form>
        </Modal>
      ) : null}
    </>
  )
}

export default BookRequestsPage
