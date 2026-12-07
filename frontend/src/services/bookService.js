import { mutate } from '../storage/db.js'
import { bookCopiesRepository } from '../repositories/bookCopies.js'
import { booksRepository } from '../repositories/books.js'
import { categoriesRepository } from '../repositories/categories.js'
import { reservationsRepository } from '../repositories/reservations.js'
import {
  DuplicateResourceError,
  InvalidReferenceError,
  NotFoundError,
  ResourceInUseError,
  ValidationError,
} from '../lib/errors.js'
import { Validator } from '../lib/validation.js'
import { paginate } from '../lib/pagination.js'
import { requireDatabase, requireStaff } from './support.js'

/**
 * Local book service.
 *
 * Mirrors the old `BookService`: title/author contains search, exact ISBN
 * search, optional category resolution, duplicate ISBN checks, paged responses,
 * and the copy/reservation delete guards. Reads stay public; writes require a
 * LIBRARIAN or ADMIN session.
 */

function toOptionalId(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : value
}

function toOptionalInteger(value) {
  if (value === undefined || value === null || value === '') {
    return null
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : value
}

export function toBookResponse(book, db) {
  const category =
    book.categoryId === undefined || book.categoryId === null
      ? null
      : categoriesRepository.findById(db, book.categoryId)
  return {
    id: book.id,
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    publisher: book.publisher ?? null,
    publicationYear: book.publicationYear ?? null,
    description: book.description ?? null,
    categoryId: book.categoryId ?? null,
    categoryName: category?.name ?? null,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
    version: book.version,
  }
}

function validateBook(payload) {
  const candidate = {
    isbn: payload?.isbn,
    title: payload?.title,
    author: payload?.author,
    publisher: payload?.publisher,
    publicationYear: toOptionalInteger(payload?.publicationYear),
    description: payload?.description,
    categoryId: toOptionalId(payload?.categoryId),
  }
  const validator = new Validator(candidate, 'book')
  validator
    .requiredString('isbn', { max: 20 })
    .requiredString('title', { max: 255 })
    .requiredString('author', { max: 180 })
    .optionalString('publisher', { max: 180 })
    .optionalInteger('publicationYear', { min: 1450, max: 2100 })
    .optionalString('description', { max: 1000 })
    .optionalId('categoryId')
  if (validator.errors.length > 0) {
    throw new ValidationError('Validation failed', {
      validationErrors: validator.errors,
    })
  }
  return candidate
}

function assertIsbnAvailable(db, isbn, exceptId = null) {
  const existing = booksRepository.findByIsbn(db, isbn)
  if (existing && existing.id !== exceptId) {
    throw new DuplicateResourceError(`Book with ISBN '${isbn}' already exists`)
  }
}

function resolveCategory(db, categoryId) {
  if (categoryId === null) {
    return null
  }
  const category = categoriesRepository.findById(db, categoryId)
  if (!category) {
    throw new InvalidReferenceError(`Category not found with id ${categoryId}`)
  }
  return category
}

export async function listBooks(params = {}) {
  const db = requireDatabase()
  const matches = booksRepository.search(db, {
    title: params.title,
    author: params.author,
    isbn: params.isbn,
  })
  const page = paginate(matches, params)
  return {
    ...page,
    content: page.content.map((book) => toBookResponse(book, db)),
  }
}

export async function getBook(id) {
  const db = requireDatabase()
  const book = booksRepository.findById(db, id)
  if (!book) {
    throw new NotFoundError(`Book not found with id ${id}`)
  }
  return toBookResponse(book, db)
}

export async function createBook(payload = {}) {
  requireStaff()
  const candidate = validateBook(payload)

  return mutate((draft) => {
    assertIsbnAvailable(draft, candidate.isbn)
    resolveCategory(draft, candidate.categoryId)
    const created = booksRepository.insert(draft, candidate)
    return toBookResponse(created, draft)
  })
}

export async function updateBook(id, payload = {}) {
  requireStaff()
  const candidate = validateBook(payload)

  return mutate((draft) => {
    const existing = booksRepository.findById(draft, id)
    if (!existing) {
      throw new NotFoundError(`Book not found with id ${id}`)
    }
    assertIsbnAvailable(draft, candidate.isbn, existing.id)
    resolveCategory(draft, candidate.categoryId)
    const updated = booksRepository.update(draft, existing.id, candidate)
    return toBookResponse(updated, draft)
  })
}

export async function deleteBook(id) {
  requireStaff()

  return mutate((draft) => {
    const book = booksRepository.findById(draft, id)
    if (!book) {
      throw new NotFoundError(`Book not found with id ${id}`)
    }
    if (bookCopiesRepository.findByBookId(draft, book.id).length > 0) {
      throw new ResourceInUseError(
        `Book ${book.id} cannot be deleted because book copies reference it`,
      )
    }
    if (reservationsRepository.findByBookId(draft, book.id).length > 0) {
      throw new ResourceInUseError(
        `Book ${book.id} cannot be deleted because reservations reference it`,
      )
    }
    // The repository also blocks book requests so a delete can never leave an
    // orphaned request in the local document.
    booksRepository.remove(draft, book.id)
  })
}
