/**
 * Compatibility facade for the local session store.
 *
 * The implementation lives in `storage/session.js` alongside the other storage
 * primitives. The exported names are unchanged so existing auth components and
 * tests keep importing the same module.
 */
export {
  SESSION_DURATION_MS,
  createSession,
  generateSessionToken,
  getSession,
  getToken,
  saveSession,
  clearSession,
} from '../storage/session.js'
