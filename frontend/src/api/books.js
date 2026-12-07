import * as bookService from '../services/bookService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Book adapter.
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

/** GET /books supports `title`, `author`, `isbn` plus pagination/sorting. */
export async function listBooks(params) {
  return run('/api/v1/books', () => bookService.listBooks(params))
}

export async function getBook(id) {
  return run(`/api/v1/books/${id}`, () => bookService.getBook(id))
}

export async function createBook(payload) {
  return run('/api/v1/books', () => bookService.createBook(payload))
}

export async function updateBook(id, payload) {
  return run(`/api/v1/books/${id}`, () => bookService.updateBook(id, payload))
}

export async function deleteBook(id) {
  return run(`/api/v1/books/${id}`, () => bookService.deleteBook(id))
}
