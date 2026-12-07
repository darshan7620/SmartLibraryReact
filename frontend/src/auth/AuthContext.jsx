import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authApi from '../api/auth.js'
import { clearSession, getSession, saveSession } from './tokenStorage.js'

const AuthContext = createContext(null)

/**
 * Holds the local authentication state.
 *
 * Identity and role come from the Phase 3 Local Storage user records, validated
 * through the local auth service. A session is persisted in `smartlibrary.auth`
 * with an expiry and is re-validated on startup; an expired or invalid session is
 * cleared. There is no JWT, backend request, or Axios interceptor in this path.
 *
 * Route guards built on this context are a usability layer only. All browser-side
 * authentication can be inspected and modified with developer tools, so it is not
 * production-grade security.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getSession())
  const [loading, setLoading] = useState(() => Boolean(getSession()?.token))

  // Re-validate a persisted session against local data on startup.
  useEffect(() => {
    const existing = getSession()
    if (!existing?.token) {
      setLoading(false)
      return undefined
    }
    let active = true
    authApi
      .me()
      .then((user) => {
        if (!active) return
        const next = saveSession({ ...existing, user })
        setSession(next)
      })
      .catch(() => {
        if (!active) return
        clearSession()
        setSession(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // End the in-memory session when the stored expiry is reached, even if the tab
  // stays open. A reload would also reject the expired session on first read.
  useEffect(() => {
    if (!session?.expiresAt) {
      return undefined
    }
    const remaining = Date.parse(session.expiresAt) - Date.now()
    if (!Number.isFinite(remaining) || remaining <= 0) {
      clearSession()
      setSession(null)
      return undefined
    }
    const timer = setTimeout(
      () => {
        clearSession()
        setSession(null)
      },
      Math.min(remaining, 2_147_483_647),
    )
    return () => clearTimeout(timer)
  }, [session?.expiresAt])

  const logout = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  const login = useCallback(async (credentials) => {
    const result = await authApi.login(credentials)
    const next = saveSession({
      token: result.token,
      user: result.user,
      issuedAt: result.issuedAt,
      expiresAt: result.expiresAt,
    })
    setSession(next)
    return result
  }, [])

  const register = useCallback((payload) => authApi.register(payload), [])

  const value = useMemo(
    () => ({
      token: session?.token ?? null,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.token && session?.user),
      role: session?.user?.role ?? null,
      isAdmin: session?.user?.role === 'ADMIN',
      isLibrarian: session?.user?.role === 'LIBRARIAN',
      isMember: session?.user?.role === 'MEMBER',
      // Staff = anyone who can use the librarian operations (librarians + admins).
      isStaff: session?.user?.role === 'LIBRARIAN' || session?.user?.role === 'ADMIN',
      loading,
      login,
      logout,
      register,
    }),
    [session, loading, login, logout, register],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
