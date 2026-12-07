import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import RegisterPage from './RegisterPage.jsx'
import { renderWithProviders } from '../test/testUtils.jsx'
import * as authApi from '../api/auth.js'

vi.mock('../api/auth.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}))

function renderRegister() {
  return renderWithProviders(
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<div>Login screen</div>} />
    </Routes>,
    { route: '/register' },
  )
}

function fill(values) {
  fireEvent.change(screen.getByLabelText(/^Full name/), { target: { value: values.fullName } })
  fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: values.email } })
  fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: values.password } })
  fireEvent.change(screen.getByLabelText(/^Confirm password/), {
    target: { value: values.confirmPassword },
  })
}

describe('RegisterPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects mismatched passwords without calling the API', () => {
    renderRegister()
    fill({
      fullName: 'Mia Member',
      email: 'mia@example.com',
      password: 'secret123',
      confirmPassword: 'secret456',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('requires a password of at least 8 characters', () => {
    renderRegister()
    fill({
      fullName: 'Mia Member',
      email: 'mia@example.com',
      password: 'short',
      confirmPassword: 'short',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument()
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('registers and returns the user to the login screen', async () => {
    authApi.register.mockResolvedValue({ id: 5, fullName: 'Mia Member', role: 'MEMBER' })
    renderRegister()
    fill({
      fullName: 'Mia Member',
      email: 'mia@example.com',
      password: 'secret123',
      confirmPassword: 'secret123',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Login screen')).toBeInTheDocument()
    expect(authApi.register).toHaveBeenCalledWith({
      fullName: 'Mia Member',
      email: 'mia@example.com',
      password: 'secret123',
      phoneNumber: null,
    })
  })

  it('surfaces backend validation errors', async () => {
    authApi.register.mockRejectedValue({
      response: {
        status: 400,
        data: { message: 'Validation failed', validationErrors: [{ field: 'email', message: 'must be a well-formed email address' }] },
      },
    })
    renderRegister()
    fill({
      fullName: 'Mia Member',
      email: 'mia@example.com',
      password: 'secret123',
      confirmPassword: 'secret123',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(
      await screen.findByText('must be a well-formed email address'),
    ).toBeInTheDocument()
  })
})
