import * as userService from '../services/userService.js'
import { toApiError } from '../lib/errors.js'

/**
 * User adapter.
 *
 * The exported functions and response shapes are unchanged, but they now call
 * the local service/repository/storage layer instead of the backend. Errors are
 * converted to the Axios-shaped envelope the existing pages already understand
 * (`error.response.data.message` / `validationErrors`).
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** GET /users supports `role`, `search` plus pagination/sorting. Staff only. */
export async function listUsers(params) {
  return run('/api/v1/users', () => userService.listUsers(params))
}

export async function getUser(id) {
  return run(`/api/v1/users/${id}`, () => userService.getUser(id))
}

export async function createUser(payload) {
  return run('/api/v1/users', () => userService.createUser(payload))
}

export async function updateUser(id, payload) {
  return run(`/api/v1/users/${id}`, () => userService.updateUser(id, payload))
}

export async function deleteUser(id) {
  return run(`/api/v1/users/${id}`, () => userService.deleteUser(id))
}
