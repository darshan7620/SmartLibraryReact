import { useState } from 'react'
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../../api/users.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { getErrorMessage, getFieldErrors } from '../../utils/errors.js'
import PageHeader from '../../components/ui/PageHeader.jsx'
import AsyncSection from '../../components/ui/AsyncSection.jsx'
import DataTable from '../../components/ui/DataTable.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Modal from '../../components/ui/Modal.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import FormField from '../../components/ui/FormField.jsx'
import Alert from '../../components/ui/Alert.jsx'

const defaultRoleOptions = ['MEMBER', 'LIBRARIAN']

const emptyValues = {
  fullName: '',
  email: '',
  password: '',
  phoneNumber: '',
  role: 'MEMBER',
  active: true,
}

function ManageUsersPage({ eyebrow = 'Librarian Console', presetRole = null, allowedRoles = null }) {
  const { user: currentUser } = useAuth()
  const [page, setPage] = useState(0)
  const [modal, setModal] = useState(null)
  const [values, setValues] = useState(() => ({ ...emptyValues, role: presetRole ?? 'MEMBER' }))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [message, setMessage] = useState(null)

  const roleOptions = allowedRoles ?? (presetRole ? [presetRole] : defaultRoleOptions)
  const title = presetRole === 'MEMBER' ? 'Students' : presetRole === 'LIBRARIAN' ? 'Librarians' : 'Users'
  const subtitle =
    presetRole === 'MEMBER'
      ? 'Manage student (member) accounts.'
      : presetRole === 'LIBRARIAN'
        ? 'Manage librarian and administrator accounts.'
        : 'Manage member and librarian accounts.'

  const { data, loading, error, reload } = useApiResource(
    () => listUsers({ page, size: 20, sort: 'fullName,asc', role: presetRole || undefined }),
    [page, presetRole],
  )

  function openCreate() {
    setValues({ ...emptyValues, role: presetRole ?? 'MEMBER' })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'create' })
  }

  function openEdit(user) {
    setValues({
      fullName: user.fullName ?? '',
      email: user.email ?? '',
      password: '',
      phoneNumber: user.phoneNumber ?? '',
      role: user.role,
      active: user.active,
    })
    setErrors({})
    setFormError(null)
    setModal({ mode: 'edit', entity: user })
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function validate() {
    const next = {}
    if (!values.fullName.trim()) next.fullName = 'Full name is required.'
    if (!values.email.trim()) next.email = 'Email is required.'
    if (modal.mode === 'create' && (!values.password || values.password.length < 8)) {
      next.password = 'Password must be at least 8 characters.'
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
      if (modal.mode === 'create') {
        await createUser({
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          password: values.password,
          phoneNumber: values.phoneNumber.trim() || null,
          role: values.role,
          active: values.active,
        })
        setMessage('User created.')
      } else {
        await updateUser(modal.entity.id, {
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          phoneNumber: values.phoneNumber.trim() || null,
          role: values.role,
          active: values.active,
        })
        setMessage('User updated.')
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
    await deleteUser(deleteTarget.id)
    setMessage('User deleted.')
    await reload()
  }

  const columns = [
    { key: 'fullName', header: 'Name', render: (user) => <span className="cell-strong">{user.fullName}</span> },
    { key: 'email', header: 'Email' },
    { key: 'phoneNumber', header: 'Phone', render: (user) => user.phoneNumber || '—' },
    { key: 'role', header: 'Role' },
    {
      key: 'active',
      header: 'Status',
      render: (user) => (user.active ? 'Active' : 'Inactive'),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (user) => (
        <div className="row-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(user)}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setDeleteTarget(user)}
            disabled={user.id === currentUser?.id}
            title={user.id === currentUser?.id ? 'You cannot delete your own account' : undefined}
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
        title={title}
        subtitle={subtitle}
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            New user
          </button>
        }
      />

      {message ? (
        <Alert tone="success" onDismiss={() => setMessage(null)}>
          {message}
        </Alert>
      ) : null}

      <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading users…">
        <DataTable
          columns={columns}
          rows={data?.content}
          emptyTitle="No users"
          emptyMessage="Create the first user account."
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
          title={modal.mode === 'create' ? 'New user' : 'Edit user'}
          onClose={() => setModal(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" form="user-form" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          }
        >
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <form id="user-form" onSubmit={handleSubmit} noValidate>
            <FormField label="Full name" error={errors.fullName} required>
              <input
                type="text"
                className="input"
                value={values.fullName}
                onChange={(event) => update('fullName', event.target.value)}
              />
            </FormField>
            <FormField label="Email" error={errors.email} required>
              <input
                type="email"
                className="input"
                value={values.email}
                onChange={(event) => update('email', event.target.value)}
              />
            </FormField>
            {modal.mode === 'create' ? (
              <FormField label="Password" error={errors.password} hint="At least 8 characters." required>
                <input
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  value={values.password}
                  onChange={(event) => update('password', event.target.value)}
                />
              </FormField>
            ) : null}
            <FormField label="Phone number" error={errors.phoneNumber}>
              <input
                type="tel"
                className="input"
                value={values.phoneNumber}
                onChange={(event) => update('phoneNumber', event.target.value)}
              />
            </FormField>
            <FormField label="Role" error={errors.role} required>
              <select
                className="input"
                value={values.role}
                onChange={(event) => update('role', event.target.value)}
              >
                {roleOptions.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </FormField>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={values.active}
                onChange={(event) => update('active', event.target.checked)}
              />
              <span>Active account</span>
            </label>
          </form>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete user"
          message={`Delete "${deleteTarget.fullName}"? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </>
  )
}

export default ManageUsersPage
