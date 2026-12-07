import { useState } from 'react'
import {
  listBookCopies,
  createBookCopy,
  updateBookCopy,
  deleteBookCopy,
} from '../../api/bookCopies.js'
import { listBooks } from '../../api/books.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage, getFieldErrors } from '../../utils/errors.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import StatusBadge from '../../components/ui/StatusBadge.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Modal from '../../components/ui/Modal.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import FormField from '../../components/ui/FormField.jsx'
import Alert from '../../components/ui/Alert.jsx'

const statusOptions = ['AVAILABLE', 'LOANED', 'RESERVED', 'MAINTENANCE', 'LOST']

const filterOptions = [{ value: '', label: 'All statuses' }, ...statusOptions.map((value) => ({ value, label: value }))]

function ManageCopiesPage({ eyebrow = 'Librarian Console' }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [modal, setModal] = useState(null)
  const [values, setValues] = useState({ copyCode: '', bookId: '', status: 'AVAILABLE' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [message, setMessage] = useState(null)

  const books = useApiResource(() => listBooks({ size: 100, sort: 'title,asc' }), [])
  const { data, loading, error, reload } = useApiResource(
    () => listBookCopies({ status: status || undefined, page, size: 20, sort: 'id,desc' }),
    [status, page],
  )

  const bookOptions = books.data?.content ?? []

  function openCreate() {
    setValues({ copyCode: '', bookId: '', status: 'AVAILABLE' })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'create' })
  }

  function openEdit(copy) {
    setValues({ copyCode: copy.copyCode ?? '', bookId: String(copy.bookId ?? ''), status: copy.status })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'edit', entity: copy })
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function changeStatus(event) {
    setStatus(event.target.value)
    setPage(0)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    const next = {}
    if (!values.copyCode.trim()) next.copyCode = 'Copy code is required.'
    if (!values.bookId) next.bookId = 'Select a book.'
    if (!values.status) next.status = 'Select a status.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      const payload = {
        copyCode: values.copyCode.trim(),
        bookId: Number(values.bookId),
        status: values.status,
      }
      if (modal.mode === 'create') {
        await createBookCopy(payload)
        setMessage('Copy created.')
      } else {
        await updateBookCopy(modal.entity.id, payload)
        setMessage('Copy updated.')
      }
      setModal(null)
      await reload()
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors)
      else setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await deleteBookCopy(deleteTarget.id)
    setMessage('Copy deleted.')
    await reload()
  }

  const columns = [
    {
      key: 'copyCode',
      header: 'Copy code',
      render: (copy) => <span className="cell-strong">{copy.copyCode}</span>,
    },
    { key: 'bookTitle', header: 'Book' },
    { key: 'status', header: 'Status', render: (copy) => <StatusBadge status={copy.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (copy) => (
        <div className="row-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(copy)}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setDeleteTarget(copy)}
          >
            Delete
          </button>
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="Book Copies"
        subtitle="Manage the physical copies held for each title."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New copy
          </button>
        }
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
            {filterOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading copies…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No copies"
          emptyMessage="Add physical copies for a book."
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

      {modal ? (
        <Modal
          title={modal.mode === 'create' ? 'New copy' : 'Edit copy'}
          onClose={() => setModal(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" form="copy-form" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <form id="copy-form" onSubmit={handleSubmit} noValidate>
            <FormField label="Copy code" error={errors.copyCode} required>
              <input
                type="text"
                className="input"
                value={values.copyCode}
                onChange={(event) => update('copyCode', event.target.value)}
              />
            </FormField>
            <FormField label="Book" error={errors.bookId} required>
              <select
                className="input"
                value={values.bookId}
                onChange={(event) => update('bookId', event.target.value)}
              >
                <option value="">Select a book…</option>
                {bookOptions.map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Status" error={errors.status} required>
              <select
                className="input"
                value={values.status}
                onChange={(event) => update('status', event.target.value)}
              >
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </FormField>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete copy"
          message={`Delete copy "${deleteTarget.copyCode}"? Copies referenced by loans cannot be deleted.`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  )
}

export default ManageCopiesPage
