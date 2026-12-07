import { useState } from 'react'
import { listBooks, createBook, updateBook, deleteBook } from '../../api/books.js'
import { listCategories } from '../../api/categories.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getErrorMessage, getFieldErrors } from '../../utils/errors.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Modal from '../../components/ui/Modal.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import FormField from '../../components/ui/FormField.jsx'
import Alert from '../../components/ui/Alert.jsx'

const emptyValues = {
  isbn: '',
  title: '',
  author: '',
  publisher: '',
  publicationYear: '',
  description: '',
  categoryId: '',
}

function ManageBooksPage({ eyebrow = 'Librarian Console' }) {
  const [page, setPage] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [term, setTerm] = useState('')
  const [modal, setModal] = useState(null)
  const [values, setValues] = useState(emptyValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [message, setMessage] = useState(null)

  const categories = useApiResource(() => listCategories({ size: 100, sort: 'name,asc' }), [])
  const { data, loading, error, reload } = useApiResource(
    () => listBooks({ title: term || undefined, page, size: 20, sort: 'title,asc' }),
    [term, page],
  )

  const categoryOptions = categories.data?.content ?? []

  function applySearch(event) {
    event.preventDefault()
    setTerm(searchInput.trim())
    setPage(0)
  }

  function openCreate() {
    setValues(emptyValues)
    setErrors({})
    setFormError(null)
    setModal({ mode: 'create' })
  }

  function openEdit(book) {
    setValues({
      isbn: book.isbn ?? '',
      title: book.title ?? '',
      author: book.author ?? '',
      publisher: book.publisher ?? '',
      publicationYear: book.publicationYear ? String(book.publicationYear) : '',
      description: book.description ?? '',
      categoryId: book.categoryId ? String(book.categoryId) : '',
    })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'edit', entity: book })
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function validate() {
    const next = {}
    if (!values.isbn.trim()) next.isbn = 'ISBN is required.'
    if (!values.title.trim()) next.title = 'Title is required.'
    if (!values.author.trim()) next.author = 'Author is required.'
    if (values.publicationYear) {
      const year = Number(values.publicationYear)
      if (!Number.isInteger(year) || year < 1450 || year > 2100) {
        next.publicationYear = 'Enter a year between 1450 and 2100.'
      }
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    if (!validate()) return
    setSaving(true)
    try {
      const payload = {
        isbn: values.isbn.trim(),
        title: values.title.trim(),
        author: values.author.trim(),
        publisher: values.publisher.trim() || null,
        publicationYear: values.publicationYear ? Number(values.publicationYear) : null,
        description: values.description.trim() || null,
        categoryId: values.categoryId ? Number(values.categoryId) : null,
      }
      if (modal.mode === 'create') {
        await createBook(payload)
        setMessage('Book created.')
      } else {
        await updateBook(modal.entity.id, payload)
        setMessage('Book updated.')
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
    await deleteBook(deleteTarget.id)
    setMessage('Book deleted.')
    await reload()
  }

  const columns = [
    {
      key: 'title',
      header: 'Title',
      render: (book) => (
        <div className="cell-stack">
          <span className="cell-strong">{book.title}</span>
          <span className="cell-sub">ISBN {book.isbn}</span>
        </div>
      ),
    },
    { key: 'author', header: 'Author' },
    { key: 'categoryName', header: 'Category', render: (book) => book.categoryName || '—' },
    { key: 'publicationYear', header: 'Year', render: (book) => book.publicationYear || '—' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (book) => (
        <div className="row-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(book)}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setDeleteTarget(book)}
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
        title="Books"
        subtitle="Create, edit and search catalogue titles."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New book
          </button>
        }
      />

      {message ? (
        <Alert tone="success" onDismiss={() => setMessage(null)}>
          {message}
        </Alert>
      ) : null}

      <form className="catalog-search" role="search" onSubmit={applySearch}>
        <input
          type="search"
          className="input catalog-term"
          placeholder="Search by title"
          aria-label="Search books by title"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading books…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No books"
          emptyMessage="Add a book to the catalogue."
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
          title={modal.mode === 'create' ? 'New book' : 'Edit book'}
          size="lg"
          onClose={() => setModal(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" form="book-form" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <form id="book-form" className="form-grid" onSubmit={handleSubmit} noValidate>
            <FormField label="ISBN" error={errors.isbn} required>
              <input
                type="text"
                className="input"
                value={values.isbn}
                onChange={(event) => update('isbn', event.target.value)}
              />
            </FormField>
            <FormField label="Title" error={errors.title} required>
              <input
                type="text"
                className="input"
                value={values.title}
                onChange={(event) => update('title', event.target.value)}
              />
            </FormField>
            <FormField label="Author" error={errors.author} required>
              <input
                type="text"
                className="input"
                value={values.author}
                onChange={(event) => update('author', event.target.value)}
              />
            </FormField>
            <FormField label="Publisher" error={errors.publisher}>
              <input
                type="text"
                className="input"
                value={values.publisher}
                onChange={(event) => update('publisher', event.target.value)}
              />
            </FormField>
            <FormField label="Publication year" error={errors.publicationYear}>
              <input
                type="number"
                className="input"
                value={values.publicationYear}
                onChange={(event) => update('publicationYear', event.target.value)}
              />
            </FormField>
            <FormField label="Category" error={errors.categoryId}>
              <select
                className="input"
                value={values.categoryId}
                onChange={(event) => update('categoryId', event.target.value)}
              >
                <option value="">No category</option>
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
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
          title="Delete book"
          message={`Delete "${deleteTarget.title}"? Books with copies or reservations cannot be deleted.`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  )
}

export default ManageBooksPage
