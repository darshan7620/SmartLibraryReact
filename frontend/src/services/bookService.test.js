import { beforeEach, describe, expect, it } from 'vitest'
import {
  DuplicateResourceError,
  ForbiddenError,
  InvalidReferenceError,
  NotFoundError,
  ResourceInUseError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { bookRequestsRepository } from '../repositories/bookRequests.js'
import { reservationsRepository } from '../repositories/reservations.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as bookService from './bookService.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)
const TIMESTAMP = '2026-12-05T10:00:00.000'

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

function signIn(role = 'LIBRARIAN') {
  saveSession({
    token: 'test-token',
    user: {
      id: 1,
      fullName: 'Test Staff',
      email: 'staff@example.com',
      role,
      active: true,
    },
  })
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('bookService reads', () => {
  it('searches title and author with contains semantics without requiring a session', async () => {
    const byTitle = await bookService.listBooks({ title: 'dune', size: 50 })
    expect(byTitle.content.map((book) => book.id)).toContain(7)

    const byAuthor = await bookService.listBooks({ author: 'orwell', size: 50 })
    expect(byAuthor.totalElements).toBeGreaterThan(0)
    expect(byAuthor.content.every((book) => book.author.toLowerCase().includes('orwell'))).toBe(
      true,
    )
  })

  it('matches ISBN exactly and ignores blank filters', async () => {
    const isbn = readDb().books[0].isbn

    const exact = await bookService.listBooks({ isbn })
    expect(exact.totalElements).toBe(1)
    expect(exact.content[0].isbn).toBe(isbn)

    const partial = await bookService.listBooks({ isbn: isbn.slice(0, 8) })
    expect(partial.totalElements).toBe(0)

    const blank = await bookService.listBooks({ title: '  ', author: '', isbn: null })
    expect(blank.totalElements).toBe(50)
  })

  it('returns a Spring-compatible sorted page with resolved category names', async () => {
    const page = await bookService.listBooks({ page: 0, size: 5, sort: 'title,asc' })

    expect(page.content).toHaveLength(5)
    expect(page.totalElements).toBe(50)
    expect(page.totalPages).toBe(10)
    expect(page.first).toBe(true)
    expect(page.last).toBe(false)
    expect(page.content[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        isbn: expect.any(String),
        title: expect.any(String),
        author: expect.any(String),
        categoryId: expect.any(Number),
        categoryName: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        version: expect.any(Number),
      }),
    )
  })

  it('returns a book response and a 404 for a missing id', async () => {
    const stored = readDb().books[0]
    const category = readDb().categories.find((item) => item.id === stored.categoryId)

    const book = await bookService.getBook(stored.id)
    expect(book).toMatchObject({
      id: stored.id,
      isbn: stored.isbn,
      title: stored.title,
      categoryId: stored.categoryId,
      categoryName: category.name,
    })
    await expect(bookService.getBook(999999)).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('bookService writes', () => {
  it('requires a staff session for create, update and delete', async () => {
    const payload = { isbn: '978-0000099999', title: 'Title', author: 'Author' }

    await expect(bookService.createBook(payload)).rejects.toBeInstanceOf(UnauthorizedError)

    signIn('MEMBER')
    await expect(bookService.createBook(payload)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(bookService.updateBook(1, payload)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(bookService.deleteBook(1)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('creates a book without a category', async () => {
    signIn()

    const created = await bookService.createBook({
      isbn: '978-0000099999',
      title: '  Uncategorised  ',
      author: '  Nobody  ',
      publisher: '',
      publicationYear: '',
      description: null,
    })

    expect(created).toMatchObject({
      id: 51,
      isbn: '978-0000099999',
      title: 'Uncategorised',
      author: 'Nobody',
      publisher: null,
      publicationYear: null,
      categoryId: null,
      categoryName: null,
      version: 0,
    })
    expect(readDb().books.find((book) => book.id === 51).categoryId).toBeNull()
  })

  it('creates a book with a resolved category and honours the publication-year limits', async () => {
    signIn()
    const category = readDb().categories[0]

    const created = await bookService.createBook({
      isbn: '978-0000099998',
      title: 'Categorised',
      author: 'Author',
      publicationYear: '2024',
      categoryId: String(category.id),
    })

    expect(created).toMatchObject({
      categoryId: category.id,
      categoryName: category.name,
      publicationYear: 2024,
    })
    expect(readDb().books.find((book) => book.id === created.id).categoryId).toBe(category.id)
  })

  it('rejects duplicate ISBNs with the backend message', async () => {
    signIn()
    const existing = readDb().books[0]

    await expect(
      bookService.createBook({ isbn: existing.isbn, title: 'Duplicate', author: 'Author' }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
    await expect(
      bookService.createBook({ isbn: existing.isbn, title: 'Duplicate', author: 'Author' }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book with ISBN '${existing.isbn}' already exists`,
    })
  })

  it('rejects invalid category references with 400', async () => {
    signIn()

    await expect(
      bookService.createBook({
        isbn: '978-0000099997',
        title: 'Bad Ref',
        author: 'Author',
        categoryId: 999999,
      }),
    ).rejects.toBeInstanceOf(InvalidReferenceError)
    await expect(
      bookService.createBook({
        isbn: '978-0000099997',
        title: 'Bad Ref',
        author: 'Author',
        categoryId: 999999,
      }),
    ).rejects.toMatchObject({ status: 400, message: 'Category not found with id 999999' })
  })

  it('validates required fields and DTO limits', async () => {
    signIn()

    await expect(
      bookService.createBook({ isbn: '', title: '', author: '' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      bookService.createBook({ isbn: 'x'.repeat(21), title: 'Title', author: 'Author' }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      bookService.createBook({
        isbn: '978-0000099996',
        title: 'Title',
        author: 'Author',
        publicationYear: 1449,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      bookService.createBook({
        isbn: '978-0000099996',
        title: 'Title',
        author: 'Author',
        publicationYear: 2101,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('updates fields, refreshes updatedAt and increments the version', async () => {
    signIn()
    const created = await bookService.createBook({
      isbn: '978-0000099995',
      title: 'Before',
      author: 'Author',
      categoryId: 1,
    })

    const updated = await bookService.updateBook(created.id, {
      isbn: created.isbn,
      title: 'After',
      author: 'New Author',
      publisher: 'Publisher',
      publicationYear: 2025,
      description: 'Updated',
      categoryId: null,
    })

    expect(updated).toMatchObject({
      id: created.id,
      title: 'After',
      author: 'New Author',
      publisher: 'Publisher',
      publicationYear: 2025,
      description: 'Updated',
      categoryId: null,
      categoryName: null,
      version: 1,
    })
    expect(updated.updatedAt).toBeTruthy()
  })

  it('rejects a duplicate ISBN on update', async () => {
    signIn()
    const [first, second] = readDb().books

    await expect(
      bookService.updateBook(second.id, {
        isbn: first.isbn,
        title: second.title,
        author: second.author,
      }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
  })

  it('deletes an unreferenced book and then reports 404', async () => {
    signIn()
    const created = await bookService.createBook({
      isbn: '978-0000099994',
      title: 'Delete Me',
      author: 'Author',
    })

    await bookService.deleteBook(created.id)
    expect(readDb().books.some((book) => book.id === created.id)).toBe(false)
    await expect(bookService.getBook(created.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('refuses to delete a book that still has copies', async () => {
    signIn()

    await expect(bookService.deleteBook(1)).rejects.toBeInstanceOf(ResourceInUseError)
    await expect(bookService.deleteBook(1)).rejects.toMatchObject({
      status: 409,
      message: 'Book 1 cannot be deleted because book copies reference it',
    })
  })

  it('refuses to delete a book referenced by a reservation', async () => {
    signIn()
    const created = await bookService.createBook({
      isbn: '978-0000099993',
      title: 'Reserved',
      author: 'Author',
    })
    mutate((draft) => {
      reservationsRepository.insert(draft, {
        userId: 2,
        bookId: created.id,
        reservationDate: TIMESTAMP,
        status: 'WAITING',
        queuePosition: 1,
        expiresAt: null,
      })
    })

    await expect(bookService.deleteBook(created.id)).rejects.toMatchObject({
      status: 409,
      message: `Book ${created.id} cannot be deleted because reservations reference it`,
    })
  })

  it('refuses to delete a book referenced by a book request', async () => {
    signIn()
    const created = await bookService.createBook({
      isbn: '978-0000099992',
      title: 'Requested',
      author: 'Author',
    })
    mutate((draft) => {
      bookRequestsRepository.insert(draft, {
        userId: 2,
        bookId: created.id,
        status: 'PENDING',
        requestedAt: TIMESTAMP,
      })
    })

    await expect(bookService.deleteBook(created.id)).rejects.toMatchObject({
      status: 409,
      message: `Book ${created.id} cannot be deleted because book requests reference it`,
    })
  })
})
