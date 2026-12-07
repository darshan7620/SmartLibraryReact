import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { getErrorMessage, getFieldErrors } from '../utils/errors.js'
import FormField from '../components/ui/FormField.jsx'
import Alert from '../components/ui/Alert.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function validate() {
    const next = {}
    if (!values.fullName.trim()) next.fullName = 'Full name is required.'
    if (!values.email.trim()) next.email = 'Email is required.'
    else if (!emailPattern.test(values.email.trim())) next.email = 'Enter a valid email address.'
    if (!values.password) next.password = 'Password is required.'
    else if (values.password.length < 8) next.password = 'Password must be at least 8 characters.'
    if (values.password !== values.confirmPassword) {
      next.confirmPassword = 'Passwords do not match.'
    }
    if (values.phoneNumber && values.phoneNumber.length > 30) {
      next.phoneNumber = 'Phone number is too long.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    if (!validate()) return
    setSubmitting(true)
    try {
      await register({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
        phoneNumber: values.phoneNumber.trim() || null,
      })
      navigate('/login', { replace: true, state: { registeredEmail: values.email.trim() } })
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
          <p className="section-eyebrow">Join the library</p>
          <h1 className="section-title">Create your account</h1>
          <p className="section-subtitle">
            Members can borrow books, reserve titles, and track their reading.
          </p>

          {formError ? <Alert tone="error">{formError}</Alert> : null}

          <form onSubmit={handleSubmit} noValidate>
            <FormField label="Full name" error={errors.fullName} required>
              <input
                type="text"
                className="input"
                autoComplete="name"
                value={values.fullName}
                onChange={(event) => update('fullName', event.target.value)}
              />
            </FormField>

            <FormField label="Email" error={errors.email} required>
              <input
                type="email"
                className="input"
                autoComplete="email"
                value={values.email}
                onChange={(event) => update('email', event.target.value)}
              />
            </FormField>

            <FormField
              label="Password"
              error={errors.password}
              hint="At least 8 characters."
              required
            >
              <input
                type="password"
                className="input"
                autoComplete="new-password"
                value={values.password}
                onChange={(event) => update('password', event.target.value)}
              />
            </FormField>

            <FormField label="Confirm password" error={errors.confirmPassword} required>
              <input
                type="password"
                className="input"
                autoComplete="new-password"
                value={values.confirmPassword}
                onChange={(event) => update('confirmPassword', event.target.value)}
              />
            </FormField>

            <FormField label="Phone number" error={errors.phoneNumber} hint="Optional.">
              <input
                type="tel"
                className="input"
                autoComplete="tel"
                value={values.phoneNumber}
                onChange={(event) => update('phoneNumber', event.target.value)}
              />
            </FormField>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="auth-alt">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export default RegisterPage
