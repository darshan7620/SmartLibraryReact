import { mutate } from '../storage/db.js'
import { booksRepository } from '../repositories/books.js'
import { categoriesRepository } from '../repositories/categories.js'
import { NotFoundError, ResourceInUseError, ValidationError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'
import { requireDatabase, requireStaff } from './support.js'

/**
 * Local category service.
 *
 * Mirrors the old `CategoryService`: paginated listing, name uniqueness,
 * category existence checks, and the "books reference it" delete guard. Reads
 * stay public; writes require a LIBRARIAN or ADMIN session.
 */

export function toCategoryResponse(category) {
  return {
    id: category.id,
    name: category.name,
    description: category.description ?? null,
    createdAt: category.createdAt,
    version: category.version,
  }
}

function validateCategory(payload) {
  const validator = new Validator(
    {
      name: payload?.name,
      description: payload?.description,
    },
    'category',
  )
  validator.requiredString('name', { max: 100 }).optionalString('description', { max: 500 })
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
}

export async function listCategories(params = {}) {
  const db = requireDatabase()
  const page = categoriesRepository.page(db, null, params)
  return {
    ...page,
    content: page.content.map(toCategoryResponse),
  }
}

export async function getCategory(id) {
  const db = requireDatabase()
  const category = categoriesRepository.findById(db, id)
  if (!category) {
    throw new NotFoundError(`Category not found with id ${id}`)
  }
  return toCategoryResponse(category)
}

export async function createCategory(payload = {}) {
  requireStaff()
  validateCategory(payload)

  return mutate((draft) => {
    const created = categoriesRepository.insert(draft, {
      name: payload?.name,
      description: payload?.description,
    })
    return toCategoryResponse(created)
  })
}

export async function updateCategory(id, payload = {}) {
  requireStaff()
  validateCategory(payload)

  return mutate((draft) => {
    const existing = categoriesRepository.findById(draft, id)
    if (!existing) {
      throw new NotFoundError(`Category not found with id ${id}`)
    }
    const updated = categoriesRepository.update(draft, existing.id, {
      name: payload?.name,
      description: payload?.description,
    })
    return toCategoryResponse(updated)
  })
}

export async function deleteCategory(id) {
  requireStaff()

  return mutate((draft) => {
    const category = categoriesRepository.findById(draft, id)
    if (!category) {
      throw new NotFoundError(`Category not found with id ${id}`)
    }
    if (booksRepository.existsByCategoryId(draft, category.id)) {
      throw new ResourceInUseError(
        `Category ${category.id} cannot be deleted because books reference it`,
      )
    }
    categoriesRepository.remove(draft, category.id)
  })
}
