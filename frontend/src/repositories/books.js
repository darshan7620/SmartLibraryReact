import { createRepository } from './base.js'
import {
  assertUniqueField,
  nowTimestamp,
  normalizeId,
  requireReference,
  trimOrNull,
  trimRequired,
} from './helpers.js'
import { ResourceInUseError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    isbn: trimRequired(data.isbn),
    title: trimRequired(data.title),
    author: trimRequired(data.author),
    publisher: trimOrNull(data.publisher),
    publicationYear:
      data.publicationYear === undefined || data.publicationYear === null || data.publicationYear === ''
        ? null
        : Number(data.publicationYear),
    description: trimOrNull(data.description),
    categoryId: normalizeId(data.categoryId),
    createdAt: trimOrNull(data.createdAt) ?? nowTimestamp(),
    updatedAt: trimOrNull(data.updatedAt) ?? nowTimestamp(),
  }
}

function validate(db, book) {
  const validator = new Validator(book, 'book')
  validator
    .requiredString('isbn', { max: 20 })
    .requiredString('title', { max: 255 })
    .requiredString('author', { max: 180 })
    .optionalString('publisher', { max: 180 })
    .optionalInteger('publicationYear', { min: 1450, max: 2100 })
    .optionalString('description', { max: 1000 })
    .optionalId('categoryId')
    .requiredDateTime('createdAt')
    .requiredDateTime('updatedAt')
    .throwIfInvalid()

  if (book.categoryId !== null) {
    requireReference(db, 'categories', book.categoryId, 'Category')
  }
  assertUniqueField(
    db,
    'books',
    'isbn',
    book.isbn,
    `Book with ISBN '${book.isbn}' already exists`,
    { exceptId: book.id },
  )
}

function beforeUpdate(db, book) {
  book.updatedAt = nowTimestamp()
}

function beforeRemove(db, book) {
  const references = []
  if (db.bookCopies.some((copy) => copy.bookId === book.id)) {
    references.push('book copies')
  }
  if (db.reservations.some((reservation) => reservation.bookId === book.id)) {
    references.push('reservations')
  }
  if (db.bookRequests.some((request) => request.bookId === book.id)) {
    references.push('book requests')
  }
  if (references.length > 0) {
    throw new ResourceInUseError(
      `Book ${book.id} cannot be deleted because ${references.join(', ')} reference it`,
    )
  }
}

export const booksRepository = {
  ...createRepository({
    key: 'books',
    counter: 'book',
    entity: 'Book',
    normalize,
    validate,
    beforeUpdate,
    beforeRemove,
  }),

  findByIsbn(db, isbn) {
    const key = trimOrNull(isbn)
    if (key === null) {
      return null
    }
    return db.books.find((book) => book.isbn === key) ?? null
  },

  existsByIsbn(db, isbn, { exceptId = null } = {}) {
    const found = this.findByIsbn(db, isbn)
    return found !== null && found.id !== exceptId
  },

  existsByCategoryId(db, categoryId) {
    return db.books.some((book) => book.categoryId === Number(categoryId))
  },

  search(db, { title, author, isbn } = {}) {
    const titleNeedle = trimOrNull(title)?.toLowerCase() ?? null
    const authorNeedle = trimOrNull(author)?.toLowerCase() ?? null
    const isbnNeedle = trimOrNull(isbn) ?? null
    return db.books.filter((book) => {
      if (titleNeedle !== null && !book.title.toLowerCase().includes(titleNeedle)) {
        return false
      }
      if (authorNeedle !== null && !book.author.toLowerCase().includes(authorNeedle)) {
        return false
      }
      if (isbnNeedle !== null && book.isbn !== isbnNeedle) {
        return false
      }
      return true
    })
  },
}
