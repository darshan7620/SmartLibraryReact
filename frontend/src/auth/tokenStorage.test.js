import { describe, it, expect } from 'vitest'
import {
  SESSION_DURATION_MS,
  createSession,
  getSession,
  getToken,
  saveSession,
  clearSession,
} from './tokenStorage.js'

describe('tokenStorage', () => {
  it('persists and reads a session', () => {
    saveSession({ token: 'abc', user: { id: 1, role: 'MEMBER' } })
    expect(getToken()).toBe('abc')
    expect(getSession().user.role).toBe('MEMBER')
  })

  it('adds a default one-hour expiry when none is supplied', () => {
    const before = Date.now()
    const saved = saveSession({ token: 'abc', user: { id: 1, role: 'MEMBER' } })
    const issuedAt = Date.parse(saved.issuedAt)
    const expiresAt = Date.parse(saved.expiresAt)
    expect(issuedAt).toBeGreaterThanOrEqual(before - 1000)
    expect(expiresAt - issuedAt).toBe(SESSION_DURATION_MS)
    expect(getSession().expiresAt).toBe(saved.expiresAt)
  })

  it('rejects and removes an expired session', () => {
    const expired = createSession(
      { id: 1, role: 'MEMBER' },
      { now: new Date(Date.now() - 2 * SESSION_DURATION_MS) },
    )
    saveSession(expired)
    expect(getSession()).toBeNull()
    expect(window.localStorage.getItem('smartlibrary.auth')).toBeNull()
  })

  it('ignores a legacy session without an expiry', () => {
    window.localStorage.setItem(
      'smartlibrary.auth',
      JSON.stringify({ token: 'legacy-jwt', user: { id: 1, role: 'MEMBER' } }),
    )
    expect(getSession()).toBeNull()
    expect(window.localStorage.getItem('smartlibrary.auth')).toBeNull()
  })

  it('returns null when nothing is stored', () => {
    expect(getSession()).toBeNull()
    expect(getToken()).toBeNull()
  })

  it('clears the session', () => {
    saveSession({ token: 'abc', user: {} })
    clearSession()
    expect(getSession()).toBeNull()
  })

  it('ignores malformed stored data', () => {
    window.localStorage.setItem('smartlibrary.auth', 'not-json')
    expect(getSession()).toBeNull()
  })
})
