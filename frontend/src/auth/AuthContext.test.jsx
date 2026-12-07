import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthContext.jsx'
import * as authApi from '../api/auth.js'
import { getSession, saveSession } from './tokenStorage.js'

vi.mock('../api/auth.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}))

function Consumer() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="status">
        {auth.loading ? 'loading' : auth.isAuthenticated ? 'in' : 'out'}
      </span>
      <span data-testid="role">{auth.role ?? 'none'}</span>
      <button type="button" onClick={() => auth.login({ email: 'a@b.c', password: 'secret123' })}>
        do-login
      </button>
      <button type="button" onClick={() => auth.logout()}>
        do-logout
      </button>
    </div>
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('starts signed out when nothing is stored', () => {
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    expect(screen.getByTestId('status')).toHaveTextContent('out')
  })

  it('stores the session and exposes the role after login', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 3600000,
      user: { id: 2, fullName: 'Mia', email: 'mia@example.com', role: 'MEMBER' },
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    fireEvent.click(screen.getByText('do-login'))

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))
    expect(screen.getByTestId('role')).toHaveTextContent('MEMBER')
    expect(getSession().token).toBe('jwt')
  })

  it('re-validates a persisted token on startup', async () => {
    saveSession({ token: 'jwt', user: { id: 9, role: 'MEMBER' } })
    authApi.me.mockResolvedValue({ id: 9, fullName: 'Old Name', role: 'LIBRARIAN' })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))
    expect(screen.getByTestId('role')).toHaveTextContent('LIBRARIAN')
  })

  it('clears an invalid persisted token', async () => {
    saveSession({ token: 'jwt', user: { id: 9, role: 'MEMBER' } })
    authApi.me.mockRejectedValue({ response: { status: 401 } })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('out'))
    expect(getSession()).toBeNull()
  })

  it('logs out by clearing state and storage', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      user: { id: 2, fullName: 'Mia', role: 'MEMBER' },
    })

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    fireEvent.click(screen.getByText('do-login'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))

    fireEvent.click(screen.getByText('do-logout'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('out'))
    expect(getSession()).toBeNull()
  })
})
