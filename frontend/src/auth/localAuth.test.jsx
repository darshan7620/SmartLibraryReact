import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthContext.jsx'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, writeDb } from '../storage/db.js'
import { createSession, saveSession, getSession } from './tokenStorage.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

function Consumer() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="status">
        {auth.loading ? 'loading' : auth.isAuthenticated ? 'in' : 'out'}
      </span>
      <span data-testid="role">{auth.role ?? 'none'}</span>
      <button
        type="button"
        onClick={() =>
          auth.login({ email: 'demo.member01@example.com', password: 'Demo123!' })
        }
      >
        login-member
      </button>
      <button type="button" onClick={() => auth.logout()}>
        logout
      </button>
    </div>
  )
}

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

beforeEach(async () => {
  await seed()
})

describe('AuthProvider with local authentication', () => {
  it('logs in from seeded data and restores the session after a remount', async () => {
    const view = render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    expect(screen.getByTestId('status')).toHaveTextContent('out')

    fireEvent.click(screen.getByText('login-member'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))
    expect(screen.getByTestId('role')).toHaveTextContent('MEMBER')

    const stored = getSession()
    expect(stored.token).not.toContain('.')
    expect(stored.user.email).toBe('demo.member01@example.com')
    expect(stored.expiresAt).toBeTruthy()

    view.unmount()

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))
    expect(screen.getByTestId('role')).toHaveTextContent('MEMBER')
  })

  it('drops an expired persisted session on startup', async () => {
    saveSession(
      createSession(
        { id: 3, fullName: 'Ava', email: 'demo.member01@example.com', role: 'MEMBER' },
        { now: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      ),
    )

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('out'))
    expect(getSession()).toBeNull()
  })

  it('clears the session and storage on logout', async () => {
    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    )
    fireEvent.click(screen.getByText('login-member'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('in'))

    fireEvent.click(screen.getByText('logout'))
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('out'))
    expect(getSession()).toBeNull()
  })
})
