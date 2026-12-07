import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import LoginPage from './LoginPage.jsx'
import { renderWithProviders } from '../test/testUtils.jsx'
import * as authApi from '../api/auth.js'

vi.mock('../api/auth.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}))

function renderLogin() {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<div>Member dashboard</div>} />
      <Route path="/librarian/dashboard" element={<div>Librarian dashboard</div>} />
      <Route path="/admin/dashboard" element={<div>Admin dashboard</div>} />
    </Routes>,
    { route: '/login' },
  )
}

const submitButton = () => screen.getByRole('button', { name: 'Sign in' })

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('blocks submission and shows inline errors when fields are empty', () => {
    renderLogin()
    fireEvent.click(submitButton())
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('signs in a member and navigates to the member dashboard', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      user: { id: 2, fullName: 'Mia', role: 'MEMBER' },
    })
    renderLogin()

    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'mia@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'secret123' } })
    fireEvent.click(submitButton())

    expect(await screen.findByText('Member dashboard')).toBeInTheDocument()
    expect(authApi.login).toHaveBeenCalledWith({ email: 'mia@example.com', password: 'secret123' })
  })

  it('sends a librarian to the librarian console', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      user: { id: 1, fullName: 'Lena', role: 'LIBRARIAN' },
    })
    renderLogin()

    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'lena@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'secret123' } })
    fireEvent.click(submitButton())

    expect(await screen.findByText('Librarian dashboard')).toBeInTheDocument()
  })

  it('shows the backend message when credentials are rejected', async () => {
    authApi.login.mockRejectedValue({
      response: { status: 401, data: { message: 'Bad credentials' } },
    })
    renderLogin()

    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'mia@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'wrong' } })
    fireEvent.click(submitButton())

    expect(await screen.findByText('Bad credentials')).toBeInTheDocument()
  })
})
