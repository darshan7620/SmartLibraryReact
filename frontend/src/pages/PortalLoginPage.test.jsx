import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import PortalLoginPage from './PortalLoginPage.jsx'
import { renderWithProviders, adminSession, librarianSession } from '../test/testUtils.jsx'
import * as authApi from '../api/auth.js'

vi.mock('../api/auth.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}))

describe('PortalLoginPage (Admin)', () => {
  beforeEach(() => vi.clearAllMocks())

  function renderAdmin() {
    return renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<PortalLoginPage role="ADMIN" />} />
        <Route path="/admin/dashboard" element={<div>Admin dashboard</div>} />
        <Route path="/librarian/login" element={<div>Librarian login</div>} />
        <Route path="/login" element={<div>Member login</div>} />
      </Routes>,
      { route: '/admin/login' },
    )
  }

  it('shows admin-specific copy and dev demo credentials', () => {
    renderAdmin()
    expect(screen.getByText('Administrator sign in')).toBeInTheDocument()
    expect(screen.getByText(/Development demo account:/)).toBeInTheDocument()
  })

  it('submits expectedRole=ADMIN and navigates to admin dashboard', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      user: { id: 3, fullName: 'Ada', role: 'ADMIN' },
    })
    renderAdmin()
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'ada@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }))
    await waitFor(() => expect(screen.getByText('Admin dashboard')).toBeInTheDocument())
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'pw',
      expectedRole: 'ADMIN',
    })
  })

  it('shows a clear error when trying to sign in as admin with a librarian account', async () => {
    authApi.login.mockRejectedValue({
      response: {
        status: 403,
        data: {
          status: 403,
          message: 'This sign-in page only accepts ADMIN accounts. Your account is registered as LIBRARIAN.',
        },
      },
    })
    renderAdmin()
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'lena@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }))
    expect(await screen.findByText(/only accepts ADMIN accounts/)).toBeInTheDocument()
  })

  it('blocks an already-signed-in librarian and offers sign out', async () => {
    authApi.me.mockResolvedValue(librarianSession.user)
    renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<PortalLoginPage role="ADMIN" />} />
      </Routes>,
      { route: '/admin/login', session: librarianSession },
    )
    expect(await screen.findByText(/This page is only for ADMIN accounts/)).toBeInTheDocument()
    const signOut = screen.getByRole('button', { name: /Sign out and continue/ })
    fireEvent.click(signOut)
    // After logout the auth provider clears session; staying on page.
  })
})

describe('PortalLoginPage (Librarian)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('submits expectedRole=LIBRARIAN', async () => {
    authApi.login.mockResolvedValue({
      token: 'jwt',
      user: { id: 1, fullName: 'Lena', role: 'LIBRARIAN' },
    })
    renderWithProviders(
      <Routes>
        <Route path="/librarian/login" element={<PortalLoginPage role="LIBRARIAN" />} />
        <Route path="/librarian/dashboard" element={<div>Librarian dashboard</div>} />
      </Routes>,
      { route: '/librarian/login' },
    )
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'lena@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /Sign in/ }))
    await waitFor(() => expect(screen.getByText('Librarian dashboard')).toBeInTheDocument())
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'lena@example.com',
      password: 'pw',
      expectedRole: 'LIBRARIAN',
    })
  })

  it('immediately redirects an already-authenticated librarian', async () => {
    authApi.me.mockResolvedValue(librarianSession.user)
    renderWithProviders(
      <Routes>
        <Route path="/librarian/login" element={<PortalLoginPage role="LIBRARIAN" />} />
        <Route path="/librarian/dashboard" element={<div>Librarian dashboard</div>} />
      </Routes>,
      { route: '/librarian/login', session: librarianSession },
    )
    expect(await screen.findByText('Librarian dashboard')).toBeInTheDocument()
  })

  it('does not redirect an admin from the librarian login page', async () => {
    authApi.me.mockResolvedValue(adminSession.user)
    renderWithProviders(
      <Routes>
        <Route path="/librarian/login" element={<PortalLoginPage role="LIBRARIAN" />} />
      </Routes>,
      { route: '/librarian/login', session: adminSession },
    )
    expect(await screen.findByText(/This page is only for LIBRARIAN accounts/)).toBeInTheDocument()
  })
})
