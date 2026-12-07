import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../auth/AuthContext.jsx'
import { saveSession } from '../auth/tokenStorage.js'

/**
 * Renders UI inside a MemoryRouter and the auth provider. Pass `session` to
 * pre-populate localStorage before rendering (useful for authenticated views).
 */
export function renderWithProviders(ui, { route = '/', session = null } = {}) {
  if (session) saveSession(session)
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  )
}

export const librarianSession = {
  token: 'test-token',
  user: { id: 1, fullName: 'Lena Librarian', email: 'lena@example.com', role: 'LIBRARIAN', active: true },
}

export const memberSession = {
  token: 'test-token',
  user: { id: 2, fullName: 'Mia Member', email: 'mia@example.com', role: 'MEMBER', active: true },
}

export const adminSession = {
  token: 'test-token',
  user: { id: 3, fullName: 'Ada Admin', email: 'ada@example.com', role: 'ADMIN', active: true },
}
