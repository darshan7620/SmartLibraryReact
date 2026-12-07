import { beforeEach, describe, expect, it } from 'vitest'
import {
  DuplicateResourceError,
  ForbiddenError,
  NotFoundError,
  ResourceInUseError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { categoriesRepository } from '../repositories/categories.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as categoryService from './categoryService.js'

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

describe('categoryService reads', () => {
  it('lists a Spring-compatible page without requiring a session', async () => {
    const page = await categoryService.listCategories({ page: 0, size: 5, sort: 'name,asc' })

    expect(page.content).toHaveLength(5)
    expect(page.totalElements).toBe(12)
    expect(page.totalPages).toBe(3)
    expect(page.first).toBe(true)
    expect(page.last).toBe(false)
    expect(page.content[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        name: expect.any(String),
        version: expect.any(Number),
      }),
    )
  })

  it('returns a category response and a 404 for a missing id', async () => {
    const db = readDb()
    const stored = db.categories[0]

    await expect(categoryService.getCategory(stored.id)).resolves.toEqual({
      id: stored.id,
      name: stored.name,
      description: stored.description,
      createdAt: stored.createdAt,
      version: stored.version,
    })
    await expect(categoryService.getCategory(999999)).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('categoryService writes', () => {
  it('requires a staff session for create, update and delete', async () => {
    await expect(categoryService.createCategory({ name: 'New' })).rejects.toBeInstanceOf(
      UnauthorizedError,
    )

    signIn('MEMBER')
    await expect(categoryService.createCategory({ name: 'New' })).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(categoryService.updateCategory(1, { name: 'New' })).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(categoryService.deleteCategory(1)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('creates, updates and deletes a category and persists each change', async () => {
    signIn()

    const created = await categoryService.createCategory({
      name: '  Poetry  ',
      description: '  Verse  ',
    })
    expect(created).toMatchObject({
      id: 13,
      name: 'Poetry',
      description: 'Verse',
      version: 0,
    })
    expect(categoriesRepository.findByName(readDb(), 'poetry')?.id).toBe(13)

    const updated = await categoryService.updateCategory(created.id, {
      name: 'Modern Poetry',
      description: null,
    })
    expect(updated).toMatchObject({
      id: 13,
      name: 'Modern Poetry',
      description: null,
      version: 1,
    })
    expect(readDb().categories.find((category) => category.id === 13).name).toBe('Modern Poetry')

    await categoryService.deleteCategory(created.id)
    expect(categoriesRepository.findById(readDb(), created.id)).toBeNull()
    await expect(categoryService.getCategory(created.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('rejects duplicate names with the backend message', async () => {
    signIn()
    const existing = readDb().categories[0]

    await expect(
      categoryService.createCategory({ name: existing.name.toUpperCase() }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
    await expect(
      categoryService.createCategory({ name: existing.name.toUpperCase() }),
    ).rejects.toMatchObject({
      status: 409,
      message: `Category with name '${existing.name.toUpperCase()}' already exists`,
    })
  })

  it('rejects a duplicate name on update', async () => {
    signIn()
    const [first, second] = readDb().categories

    await expect(
      categoryService.updateCategory(second.id, { name: first.name }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
  })

  it('validates name and description limits', async () => {
    signIn()

    await expect(categoryService.createCategory({ name: '   ' })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(
      categoryService.createCategory({ name: 'x'.repeat(101) }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      categoryService.createCategory({ name: 'Valid', description: 'x'.repeat(501) }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('refuses to delete a category referenced by books', async () => {
    signIn()

    await expect(categoryService.deleteCategory(1)).rejects.toBeInstanceOf(ResourceInUseError)
    await expect(categoryService.deleteCategory(1)).rejects.toMatchObject({
      status: 409,
      message: 'Category 1 cannot be deleted because books reference it',
    })
  })
})
