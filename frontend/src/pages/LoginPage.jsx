import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { getErrorMessage, getFieldErrors } from '../utils/errors.js'
import FormField from '../components/ui/FormField.jsx'
import Alert from '../components/ui/Alert.jsx'

function dashboardFor(role) {
  if (role === 'ADMIN') return '/admin/dashboard'
  if (role === 'LIBRARIAN') return '/librarian/dashboard'
  return '/dashboard'
}

function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const registeredEmail = location.state?.registeredEmail

  const [values, setValues] = useState({ email: registeredEmail ?? '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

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
      const result = await login({ email: values.email.trim(), password: values.password })
      const requested = location.state?.from?.pathname
      const role = result.user?.role
      const target = dashboardFor(role)
      const canUseRequested =
        requested &&
        (requested.startsWith('/admin') ? role === 'ADMIN' : true) &&
        (requested.startsWith('/librarian') ? role === 'LIBRARIAN' || role === 'ADMIN' : true) &&
        (requested.startsWith('/dashboard') ? role === 'MEMBER' : true)
      navigate(canUseRequested ? requested : target, { replace: true })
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

  return (
    <section className="section auth-section">
      <div className="container auth-container">
        <div className="auth-card">
          <p className="section-eyebrow">Welcome back</p>
          <h1 className="section-title">Sign in</h1>
          <p className="section-subtitle">
            Access your loans, reservations, and library account.
          </p>

          {registeredEmail ? (
            <Alert tone="success">
              Your account was created. Sign in to continue.
            </Alert>
          ) : null}
          {formError ? <Alert tone="error">{formError}</Alert> : null}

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
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="auth-alt">
            New to Smart Library? <Link to="/register">Create an account</Link> ·{' '}
            <Link to="/librarian/login">Librarian sign in</Link> · <Link to="/admin/login">Administrator sign in</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export default LoginPage
