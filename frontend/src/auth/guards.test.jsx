import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import RequireAuth from './RequireAuth.jsx'
import RequireRole from './RequireRole.jsx'
import { renderWithProviders, librarianSession, memberSession, adminSession } from '../test/testUtils.jsx'
import * as authApi from '../api/auth.js'

vi.mock('../api/auth.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}))

function guarded(session) {
  return renderWithProviders(
    <Routes>
      <Route element={<RequireAuth />}>
        <Route path="/dashboard" element={<div>Protected dashboard</div>} />
      </Route>
      <Route path="/login" element={<div>Login screen</div>} />
    </Routes>,
    { route: '/dashboard', session },
  )
}

describe('RequireAuth', () => {
  beforeEach(() => vi.clearAllMocks())

  it('redirects anonymous visitors to login', async () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<div>Protected dashboard</div>} />
        </Route>
        <Route path="/login" element={<div>Login screen</div>} />
      </Routes>,
      { route: '/dashboard' },
    )

    expect(await screen.findByText('Login screen')).toBeInTheDocument()
    expect(screen.queryByText('Protected dashboard')).not.toBeInTheDocument()
  })

  it('renders protected content for an authenticated user', async () => {
    authApi.me.mockResolvedValue(librarianSession.user)
    guarded(librarianSession)
    expect(await screen.findByText('Protected dashboard')).toBeInTheDocument()
  })
})

describe('RequireRole', () => {
  beforeEach(() => vi.clearAllMocks())

  function roleRoute(session) {
    return renderWithProviders(
      <Routes>
        <Route element={<RequireRole role="LIBRARIAN" />}>
          <Route path="/librarian/dashboard" element={<div>Librarian console</div>} />
        </Route>
        <Route path="/forbidden" element={<div>Forbidden page</div>} />
      </Routes>,
      { route: '/librarian/dashboard', session },
    )
  }

  it('allows a user with the required role', async () => {
    authApi.me.mockResolvedValue(librarianSession.user)
    roleRoute(librarianSession)
    expect(await screen.findByText('Librarian console')).toBeInTheDocument()
  })

  it('redirects a user without the required role', async () => {
    authApi.me.mockResolvedValue(memberSession.user)
    roleRoute(memberSession)
    await waitFor(() => expect(screen.getByText('Forbidden page')).toBeInTheDocument())
    expect(screen.queryByText('Librarian console')).not.toBeInTheDocument()
  })

  function adminRoute(session) {
    return renderWithProviders(
      <Routes>
        <Route element={<RequireRole role="ADMIN" />}>
          <Route path="/admin/dashboard" element={<div>Admin console</div>} />
        </Route>
        <Route path="/forbidden" element={<div>Forbidden page</div>} />
      </Routes>,
      { route: '/admin/dashboard', session },
    )
  }

  it('allows an administrator into an admin-only subtree', async () => {
    authApi.me.mockResolvedValue(adminSession.user)
    adminRoute(adminSession)
    expect(await screen.findByText('Admin console')).toBeInTheDocument()
  })

  it('keeps a librarian out of an admin-only subtree', async () => {
    authApi.me.mockResolvedValue(librarianSession.user)
    adminRoute(librarianSession)
    await waitFor(() => expect(screen.getByText('Forbidden page')).toBeInTheDocument())
    expect(screen.queryByText('Admin console')).not.toBeInTheDocument()
  })

  function staffRoute(session) {
    return renderWithProviders(
      <Routes>
        <Route element={<RequireRole roles={['LIBRARIAN', 'ADMIN']} />}>
          <Route path="/librarian/dashboard/requests" element={<div>Staff requests</div>} />
        </Route>
        <Route path="/forbidden" element={<div>Forbidden page</div>} />
      </Routes>,
      { route: '/librarian/dashboard/requests', session },
    )
  }

  it('lets an administrator use a shared staff route', async () => {
    authApi.me.mockResolvedValue(adminSession.user)
    staffRoute(adminSession)
    expect(await screen.findByText('Staff requests')).toBeInTheDocument()
  })

  it('redirects a member from a librarian route', async () => {
    authApi.me.mockResolvedValue(memberSession.user)
    roleRoute(memberSession)
    await waitFor(() => expect(screen.getByText('Forbidden page')).toBeInTheDocument())
    expect(screen.queryByText('Librarian console')).not.toBeInTheDocument()
  })

  it('redirects an anonymous visitor from an admin-only route to the admin login page', async () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireRole role="ADMIN" />}>
          <Route path="/admin/dashboard" element={<div>Admin console</div>} />
        </Route>
        <Route path="/admin/login" element={<div>Admin login</div>} />
      </Routes>,
      { route: '/admin/dashboard' },
    )
    expect(await screen.findByText('Admin login')).toBeInTheDocument()
  })

  it('redirects an anonymous visitor from a staff route to the librarian login page', async () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireRole roles={['LIBRARIAN', 'ADMIN']} />}>
          <Route path="/librarian/dashboard" element={<div>Staff console</div>} />
        </Route>
        <Route path="/librarian/login" element={<div>Librarian login</div>} />
      </Routes>,
      { route: '/librarian/dashboard' },
    )
    expect(await screen.findByText('Librarian login')).toBeInTheDocument()
  })

  it('redirects an anonymous visitor from a member route to the generic login page', async () => {
    renderWithProviders(
      <Routes>
        <Route element={<RequireRole role="MEMBER" />}>
          <Route path="/dashboard" element={<div>Member console</div>} />
        </Route>
        <Route path="/login" element={<div>Login screen</div>} />
      </Routes>,
      { route: '/dashboard' },
    )
    expect(await screen.findByText('Login screen')).toBeInTheDocument()
  })
})
