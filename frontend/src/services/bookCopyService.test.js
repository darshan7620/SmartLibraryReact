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
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as bookCopyService from './bookCopyService.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

function signIn(role = 'LIBRARIAN') {
  saveSession({
    token: 'test-token',
    user: {
      id: role === 'MEMBER' ? 2 : 1,
      fullName: 'Test User',
      email: 'user@example.com',
      role,
      active: true,
    },
  })
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('bookCopyService reads', () => {
  it('requires an authenticated session', async () => {
    await expect(bookCopyService.listBookCopies()).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(bookCopyService.getBookCopy(1)).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('lets a member list copies filtered by book and status', async () => {
    signIn('MEMBER')
    const db = readDb()

    const byBook = await bookCopyService.listBookCopies({ bookId: '1', size: 50 })
    const expectedByBook = db.bookCopies.filter((copy) => copy.bookId === 1)
    expect(byBook.totalElements).toBe(expectedByBook.length)
    expect(byBook.content.every((copy) => copy.bookId === 1)).toBe(true)

    const byStatus = await bookCopyService.listBookCopies({ status: 'MAINTENANCE', size: 50 })
    expect(byStatus.totalElements).toBe(
      db.bookCopies.filter((copy) => copy.status === 'MAINTENANCE').length,
    )
    expect(byStatus.content.every((copy) => copy.status === 'MAINTENANCE')).toBe(true)

    const combined = await bookCopyService.listBookCopies({
      bookId: 1,
      status: 'AVAILABLE',
      size: 50,
    })
    expect(
      combined.content.every((copy) => copy.bookId === 1 && copy.status === 'AVAILABLE'),
    ).toBe(true)
  })

  it('returns a page with resolved book titles and rejects an invalid status filter', async () => {
    signIn('MEMBER')
    const page = await bookCopyService.listBookCopies({ page: 0, size: 5, sort: 'id,desc' })

    expect(page.content).toHaveLength(5)
    expect(page.totalElements).toBe(173)
    expect(page.totalPages).toBe(35)
    expect(page.content[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        copyCode: expect.any(String),
        bookId: expect.any(Number),
        bookTitle: expect.any(String),
        status: expect.any(String),
        acquiredAt: expect.any(String),
        version: expect.any(Number),
      }),
    )
    await expect(bookCopyService.listBookCopies({ status: 'UNKNOWN' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })

  it('returns a copy response and a 404 for a missing id', async () => {
    signIn('MEMBER')
    const stored = readDb().bookCopies[0]
    const book = readDb().books.find((item) => item.id === stored.bookId)

    await expect(bookCopyService.getBookCopy(stored.id)).resolves.toMatchObject({
      id: stored.id,
      copyCode: stored.copyCode,
      bookId: stored.bookId,
      bookTitle: book.title,
      status: stored.status,
    })
    await expect(bookCopyService.getBookCopy(999999)).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('bookCopyService writes', () => {
  it('requires a staff session for create, update and delete', async () => {
    const payload = { copyCode: 'COPY-TEST-1', bookId: 1, status: 'AVAILABLE' }

    await expect(bookCopyService.createBookCopy(payload)).rejects.toBeInstanceOf(
      UnauthorizedError,
    )

    signIn('MEMBER')
    await expect(bookCopyService.createBookCopy(payload)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(bookCopyService.updateBookCopy(1, payload)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(bookCopyService.deleteBookCopy(1)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('creates, updates and deletes a copy and persists each change', async () => {
    signIn()

    const created = await bookCopyService.createBookCopy({
      copyCode: '  COPY-TEST-1  ',
      bookId: '1',
      status: 'AVAILABLE',
    })
    expect(created).toMatchObject({
      id: 174,
      copyCode: 'COPY-TEST-1',
      bookId: 1,
      status: 'AVAILABLE',
      version: 0,
    })
    expect(created.acquiredAt).toEqual(expect.any(String))
    expect(readDb().bookCopies.find((copy) => copy.id === 174).copyCode).toBe('COPY-TEST-1')

    const updated = await bookCopyService.updateBookCopy(created.id, {
      copyCode: 'COPY-TEST-1B',
      bookId: 2,
      status: 'MAINTENANCE',
    })
    expect(updated).toMatchObject({
      id: 174,
      copyCode: 'COPY-TEST-1B',
      bookId: 2,
      status: 'MAINTENANCE',
      acquiredAt: created.acquiredAt,
      version: 1,
    })

    await bookCopyService.deleteBookCopy(created.id)
    expect(readDb().bookCopies.some((copy) => copy.id === created.id)).toBe(false)
    await expect(bookCopyService.getBookCopy(created.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('rejects duplicate copy codes with the backend message', async () => {
    signIn()
    const created = await bookCopyService.createBookCopy({
      copyCode: 'COPY-TEST-2',
      bookId: 1,
      status: 'AVAILABLE',
    })

    await expect(
      bookCopyService.createBookCopy({
        copyCode: created.copyCode,
        bookId: 1,
        status: 'AVAILABLE',
      }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
    await expect(
      bookCopyService.createBookCopy({
        copyCode: created.copyCode,
        bookId: 1,
        status: 'AVAILABLE',
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Book copy with code '${created.copyCode}' already exists`,
    })
  })

  it('rejects a duplicate copy code on update', async () => {
    signIn()
    const first = await bookCopyService.createBookCopy({
      copyCode: 'COPY-TEST-3',
      bookId: 1,
      status: 'AVAILABLE',
    })
    const second = await bookCopyService.createBookCopy({
      copyCode: 'COPY-TEST-4',
      bookId: 1,
      status: 'AVAILABLE',
    })

    await expect(
      bookCopyService.updateBookCopy(second.id, {
        copyCode: first.copyCode,
        bookId: 1,
        status: 'AVAILABLE',
      }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
  })

  it('rejects an invalid book reference with 400', async () => {
    signIn()

    await expect(
      bookCopyService.createBookCopy({
        copyCode: 'COPY-TEST-5',
        bookId: 999999,
        status: 'AVAILABLE',
      }),
    ).rejects.toBeInstanceOf(InvalidReferenceError)
    await expect(
      bookCopyService.createBookCopy({
        copyCode: 'COPY-TEST-5',
        bookId: 999999,
        status: 'AVAILABLE',
      }),
    ).rejects.toMatchObject({ status: 400, message: 'Book not found with id 999999' })
  })

  it('validates copy code, book and status', async () => {
    signIn()

    await expect(
      bookCopyService.createBookCopy({ copyCode: '', bookId: 1, status: 'AVAILABLE' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      bookCopyService.createBookCopy({
        copyCode: 'x'.repeat(51),
        bookId: 1,
        status: 'AVAILABLE',
      }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      bookCopyService.createBookCopy({ copyCode: 'COPY-TEST-6', bookId: '', status: '' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('refuses to delete a copy referenced by a loan', async () => {
    signIn()
    const copyId = readDb().loans[0].bookCopyId

    await expect(bookCopyService.deleteBookCopy(copyId)).rejects.toBeInstanceOf(
      ResourceInUseError,
    )
    await expect(bookCopyService.deleteBookCopy(copyId)).rejects.toMatchObject({
      status: 409,
      message: `Book copy ${copyId} cannot be deleted because loans reference it`,
    })
  })
})
