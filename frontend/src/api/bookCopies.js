import * as bookCopyService from '../services/bookCopyService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Book-copy adapter.
 *
 * The exported functions and response shapes are unchanged, but they now call
 * the local service/repository/storage layer instead of the backend. Errors are
 * converted to the Axios-shaped envelope the existing pages already understand.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** GET /book-copies supports `bookId` and `status` plus pagination. Requires authentication. */
export async function listBookCopies(params) {
  return run('/api/v1/book-copies', () => bookCopyService.listBookCopies(params))
}

export async function getBookCopy(id) {
  return run(`/api/v1/book-copies/${id}`, () => bookCopyService.getBookCopy(id))
}

export async function createBookCopy(payload) {
  return run('/api/v1/book-copies', () => bookCopyService.createBookCopy(payload))
}

export async function updateBookCopy(id, payload) {
  return run(`/api/v1/book-copies/${id}`, () => bookCopyService.updateBookCopy(id, payload))
}

export async function deleteBookCopy(id) {
  return run(`/api/v1/book-copies/${id}`, () => bookCopyService.deleteBookCopy(id))
}
