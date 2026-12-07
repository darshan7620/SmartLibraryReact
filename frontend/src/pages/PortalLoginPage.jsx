import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { getErrorMessage, getFieldErrors } from '../utils/errors.js'
import FormField from '../components/ui/FormField.jsx'
import Alert from '../components/ui/Alert.jsx'

/**
 * Role-specific sign-in pages for staff portals. Each portal maps 1:1 onto a
 * local role and calls the same local login operation, passing the expected role
 * so the service can reject credentials that belong to the other portal. The
 * route guards and expected-role checks are a usability layer only; browser-side
 * checks are not a security boundary.
 */
export const PORTALS = {
  ADMIN: {
    role: 'ADMIN',
    eyebrow: 'Admin Console',
    title: 'Administrator sign in',
    subtitle: 'Library-wide management, staff accounts, and system reports.',
    root: '/admin',
    dashboard: '/admin/dashboard',
    otherPortal: { to: '/librarian/login', label: 'Librarian sign in' },
    demoEmail: 'demo.admin@example.com',
  },
  LIBRARIAN: {
    role: 'LIBRARIAN',
    eyebrow: 'Librarian Console',
    title: 'Librarian sign in',
    subtitle: 'Approve requests, issue and return books, and run daily circulation.',
    root: '/librarian',
    dashboard: '/librarian/dashboard',
    otherPortal: { to: '/admin/login', label: 'Administrator sign in' },
    demoEmail: 'demo.librarian1@example.com',
  },
}

const DEMO_PASSWORD = 'Demo123!'

function PortalLoginPage({ role }) {
  const portal = PORTALS[role] ?? PORTALS.LIBRARIAN
  const { login, logout, isAuthenticated, role: currentRole, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // A signed-in user who already holds this portal's role goes straight in.
  if (isAuthenticated && currentRole === portal.role) {
    return <Navigate to={portal.dashboard} replace />
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function validate() {
    const next = {}
    if (!values.email.trim()) next.email = 'Email is required.'
    if (!values.password) next.password = 'Password is required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    if (!validate()) return
    setSubmitting(true)
    try {
      await login({
        email: values.email.trim(),
        password: values.password,
        expectedRole: portal.role,
      })
      const requested = location.state?.from?.pathname
      const canReturn = requested && requested.startsWith(portal.root)
      navigate(canReturn ? requested : portal.dashboard, { replace: true })
    } catch (error) {
      const fieldErrors = getFieldErrors(error)
      if (Object.keys(fieldErrors).length) {
        setErrors(fieldErrors)
      } else {
        setFormError(getErrorMessage(error))
      }
    } finally {
      setSubmitting(false)
    }
  }

  function handleSwitchAccount() {
    logout()
    setFormError(null)
    setValues({ email: '', password: '' })
  }

  // Signed in with a different role: never let them use this portal's form.
  if (isAuthenticated) {
    return (
      <section className="section auth-section">
        <div className="container auth-container">
          <div className="auth-card">
            <p className="section-eyebrow">{portal.eyebrow}</p>
            <h1 className="section-title">{portal.title}</h1>
            <Alert tone="info">
              You are signed in as {user?.fullName} ({currentRole}). This page is only for {portal.role}{' '}
              accounts.
            </Alert>
            <button type="button" className="btn btn-primary btn-block" onClick={handleSwitchAccount}>
              Sign out and continue
            </button>
            <p className="auth-alt">
              <Link to={portal.otherPortal.to}>{portal.otherPortal.label}</Link> ·{' '}
              <Link to="/">Back to the library</Link>
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="section auth-section">
      <div className="container auth-container">
        <div className="auth-card">
          <p className="section-eyebrow">{portal.eyebrow}</p>
          <h1 className="section-title">{portal.title}</h1>
          <p className="section-subtitle">{portal.subtitle}</p>

          {formError ? <Alert tone="error">{formError}</Alert> : null}
          {import.meta.env.DEV ? (
            <Alert tone="info">
              Development demo account: <strong>{portal.demoEmail}</strong> / <strong>{DEMO_PASSWORD}</strong>.
              Demo data is only seeded locally.
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} noValidate>
            <FormField label="Email" error={errors.email} required>
              <input
                type="email"
                className="input"
                autoComplete="email"
                value={values.email}
                onChange={(event) => update('email', event.target.value)}
              />
            </FormField>

            <FormField label="Password" error={errors.password} required>
              <input
                type="password"
                className="input"
                autoComplete="current-password"
                value={values.password}
                onChange={(event) => update('password', event.target.value)}
              />
            </FormField>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Signing in…' : `Sign in as ${portal.role === 'ADMIN' ? 'administrator' : 'librarian'}`}
            </button>
          </form>

          <p className="auth-alt">
            <Link to={portal.otherPortal.to}>{portal.otherPortal.label}</Link> ·{' '}
            <Link to="/login">Member sign in</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export default PortalLoginPage
