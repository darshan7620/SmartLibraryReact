import * as authService from '../services/authService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Authentication adapter.
 *
 * The exported functions and response shapes are unchanged, but they now call
 * the local browser auth service instead of the backend. Errors are converted to
 * the Axios-shaped envelope the existing pages already understand
 * (`error.response.data.message` / `validationErrors`).
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** POST /auth/login → { token, tokenType, expiresIn, user } */
export async function login(credentials) {
  return run('/api/v1/auth/login', () => authService.login(credentials))
}

/** POST /auth/register → UserResponse (always a MEMBER). */
export async function register(payload) {
  return run('/api/v1/auth/register', () => authService.register(payload))
}

/** GET /auth/me → UserResponse for the current local session. */
export async function me() {
  return run('/api/v1/auth/me', () => authService.me())
}
