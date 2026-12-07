import { useState } from 'react'
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../../api/categories.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage, getFieldErrors } from '../../utils/errors.js'
import { formatDateTime } from '../../utils/format.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Modal from '../../components/ui/Modal.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import FormField from '../../components/ui/FormField.jsx'
import Alert from '../../components/ui/Alert.jsx'

function ManageCategoriesPage({ eyebrow = 'Librarian Console' }) {
  const [page, setPage] = useState(0)
  const [modal, setModal] = useState(null)
  const [values, setValues] = useState({ name: '', description: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [message, setMessage] = useState(null)

  const { data, loading, error, reload } = useApiResource(
    () => listCategories({ page, size: 20, sort: 'name,asc' }),
    [page],
  )

  function openCreate() {
    setValues({ name: '', description: '' })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'create' })
  }

  function openEdit(category) {
    setValues({ name: category.name, description: category.description ?? '' })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'edit', entity: category })
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    if (!values.name.trim()) {
      setErrors({ name: 'Name is required.' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description.trim() || null,
      }
      if (modal.mode === 'create') {
        await createCategory(payload)
        setMessage('Category created.')
      } else {
        await updateCategory(modal.entity.id, payload)
        setMessage('Category updated.')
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
    await deleteCategory(deleteTarget.id)
    setMessage('Category deleted.')
    await reload()
  }

  const columns = [
    { key: 'name', header: 'Name', render: (category) => <span className="cell-strong">{category.name}</span> },
    { key: 'description', header: 'Description', render: (category) => category.description || '—' },
    { key: 'createdAt', header: 'Created', render: (category) => formatDateTime(category.createdAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (category) => (
        <div className="row-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(category)}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setDeleteTarget(category)}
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
        title="Categories"
        subtitle="Organise the catalogue into subject categories."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New category
          </button>
        }
      />

      {message ? (
        <Alert tone="success" onDismiss={() => setMessage(null)}>
          {message}
        </Alert>
      ) : null}

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading categories…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No categories"
          emptyMessage="Create a category to get started."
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
          title={modal.mode === 'create' ? 'New category' : 'Edit category'}
          onClose={() => setModal(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" form="category-form" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <form id="category-form" onSubmit={handleSubmit} noValidate>
            <FormField label="Name" error={errors.name} required>
              <input
                type="text"
                className="input"
                value={values.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </FormField>
            <FormField label="Description" error={errors.description}>
              <textarea
                className="input"
                rows={3}
                value={values.description}
                onChange={(event) => update('description', event.target.value)}
              />
            </FormField>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete category"
          message={`Delete "${deleteTarget.name}"? Categories used by books cannot be deleted.`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  )
}

export default ManageCategoriesPage
