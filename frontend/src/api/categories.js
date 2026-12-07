import * as categoryService from '../services/categoryService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Category adapter.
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

export async function listCategories(params) {
  return run('/api/v1/categories', () => categoryService.listCategories(params))
}

export async function getCategory(id) {
  return run(`/api/v1/categories/${id}`, () => categoryService.getCategory(id))
}

export async function createCategory(payload) {
  return run('/api/v1/categories', () => categoryService.createCategory(payload))
}

export async function updateCategory(id, payload) {
  return run(`/api/v1/categories/${id}`, () => categoryService.updateCategory(id, payload))
}

export async function deleteCategory(id) {
  return run(`/api/v1/categories/${id}`, () => categoryService.deleteCategory(id))
}
