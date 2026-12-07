import { AUTH_KEY } from './keys.js'

/**
 * Local authentication session persistence.
 *
 * A session is completely separate from the library data document so signing out
 * never erases data, and clearing/resetting data never signs the user out by
 * accident. The value stored under `smartlibrary.auth` is:
 *
 *   { token, user, issuedAt, expiresAt }
 *
 * `token` is an opaque random identifier, not a JWT. It only keeps the existing
 * `{ token, user }` session shape and `getToken()` contract used by older code.
 *
 * Sessions written by the old JWT build have no `issuedAt`/`expiresAt` and are
 * treated as invalid, so they are discarded on first read instead of granting a
 * local session to a token the browser cannot verify.
 *
 * Browser-side sessions are readable and editable through developer tools. This
 * is a convenience for the local demo, not a security boundary.
 */

export const SESSION_DURATION_MS = 60 * 60 * 1000
const TOKEN_BYTES = 32

function getStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null
    }
    return window.localStorage
  } catch {
    return null
  }
}

function isTimestamp(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isSessionShape(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.token === 'string' &&
    value.token.length > 0 &&
    value.user !== null &&
    typeof value.user === 'object' &&
    !Array.isArray(value.user) &&
    isTimestamp(value.issuedAt) &&
    isTimestamp(value.expiresAt)
  )
}

function toBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Generate an opaque, non-guessable session identifier. */
export function generateSessionToken() {
  const cryptoObject = globalThis.crypto
  if (!cryptoObject || typeof cryptoObject.getRandomValues !== 'function') {
    throw new Error('Web Crypto is not available in this environment')
  }
  return toBase64Url(cryptoObject.getRandomValues(new Uint8Array(TOKEN_BYTES)))
}

/**
 * Build (but do not save) a session for a safe user profile. The default lifetime
 * mirrors the old JWT default of one hour.
 */
export function createSession(
  user,
  { now = new Date(), durationMs = SESSION_DURATION_MS } = {},
) {
  const issuedAt = new Date(now).toISOString()
  const expiresAt = new Date(new Date(now).getTime() + durationMs).toISOString()
  return {
    token: generateSessionToken(),
    user,
    issuedAt,
    expiresAt,
  }
}

/**
 * Read the current session. Missing, malformed, legacy JWT, or expired sessions
 * return `null`; an expired/malformed stored value is removed on read.
 */
export function getSession({ now = new Date() } = {}) {
  const storage = getStorage()
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(AUTH_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw)
    if (!isSessionShape(parsed)) {
      storage.removeItem(AUTH_KEY)
      return null
    }
    if (Date.parse(parsed.expiresAt) <= now.getTime()) {
      storage.removeItem(AUTH_KEY)
      return null
    }
    return parsed
  } catch {
    try {
      storage.removeItem(AUTH_KEY)
    } catch {
      // A storage error is handled by returning no session.
    }
    return null
  }
}

/** Read the opaque session token, or `null` when there is no valid session. */
export function getToken() {
  return getSession()?.token ?? null
}

/**
 * Persist a session. `issuedAt` and `expiresAt` are added when absent so existing
 * callers that only pass `{ token, user }` keep working.
 */
export function saveSession(
  session,
  { now = new Date(), durationMs = SESSION_DURATION_MS } = {},
) {
  const storage = getStorage()
  if (!storage) {
    return null
  }
  const issuedAt = isTimestamp(session?.issuedAt)
    ? session.issuedAt
    : new Date(now).toISOString()
  const expiresAt = isTimestamp(session?.expiresAt)
    ? session.expiresAt
    : new Date(new Date(now).getTime() + durationMs).toISOString()
  const normalized = { ...session, issuedAt, expiresAt }
  if (!isSessionShape(normalized)) {
    return null
  }
  storage.setItem(AUTH_KEY, JSON.stringify(normalized))
  return normalized
}

/** Remove only the session; library data is untouched. */
export function clearSession() {
  const storage = getStorage()
  if (!storage) {
    return
  }
  storage.removeItem(AUTH_KEY)
}
