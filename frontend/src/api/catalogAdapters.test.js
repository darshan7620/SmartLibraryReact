import { beforeEach, describe, expect, it } from 'vitest'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as booksApi from './books.js'
import * as categoriesApi from './categories.js'
import * as bookCopiesApi from './bookCopies.js'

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

describe('catalogue adapters', () => {
  it('keep the PageResponse shape for public book and category reads', async () => {
    const books = await booksApi.listBooks({ page: 0, size: 5, sort: 'title,asc' })
    expect(books).toMatchObject({
      page: 0,
      size: 5,
      totalElements: 50,
      totalPages: 10,
      first: true,
      last: false,
    })
    expect(books.content).toHaveLength(5)

    const categories = await categoriesApi.listCategories({ page: 0, size: 5 })
    expect(categories).toMatchObject({
      page: 0,
      size: 5,
      totalElements: 12,
      totalPages: 3,
    })
  })

  it('convert library errors into the Axios-compatible envelope', async () => {
    signIn()
    const existing = readDb().categories[0]

    await expect(
      categoriesApi.createCategory({ name: existing.name }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        status: 409,
        data: {
          status: 409,
          message: `Category with name '${existing.name}' already exists`,
          path: '/api/v1/categories',
        },
      },
    })
  })

  it('expose 401/403 status codes for protected copy reads and catalogue writes', async () => {
    await expect(bookCopiesApi.listBookCopies({})).rejects.toMatchObject({
      status: 401,
      response: { status: 401, data: { message: 'Authentication required' } },
    })

    signIn('MEMBER')
    await expect(
      booksApi.createBook({ isbn: '978-0000011111', title: 'Title', author: 'Author' }),
    ).rejects.toMatchObject({
      status: 403,
      response: { status: 403, data: { message: 'Access denied' } },
    })
  })

  it('return 404 for a missing catalogue resource', async () => {
    await expect(categoriesApi.getCategory(999999)).rejects.toMatchObject({
      status: 404,
      response: {
        status: 404,
        data: { message: 'Category not found with id 999999' },
      },
    })
  })
})
