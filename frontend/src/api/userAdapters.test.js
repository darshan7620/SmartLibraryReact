import { beforeEach, describe, expect, it } from 'vitest'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as usersApi from './users.js'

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
      id: role === 'ADMIN' ? 15 : role === 'LIBRARIAN' ? 1 : 3,
      fullName: `Test ${role}`,
      email: `test.${role.toLowerCase()}@example.com`,
      role,
      active: true,
    },
  })
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('user adapters', () => {
  it('keep the PageResponse shape and omit password fields', async () => {
    signIn()
    const page = await usersApi.listUsers({ page: 0, size: 5, sort: 'fullName,asc' })

    expect(page).toMatchObject({
      page: 0,
      size: 5,
      totalElements: 15,
      totalPages: 3,
      first: true,
      last: false,
    })
    expect(page.content).toHaveLength(5)
    expect(page.content[0]).not.toHaveProperty('passwordHash')
  })

  it('expose 401 and 403 statuses for protected user management', async () => {
    await expect(usersApi.listUsers({})).rejects.toMatchObject({
      status: 401,
      response: { status: 401, data: { message: 'Authentication required' } },
    })

    signIn('MEMBER')
    await expect(usersApi.listUsers({})).rejects.toMatchObject({
      status: 403,
      response: { status: 403, data: { message: 'Access denied' } },
    })
  })

  it('expose the privileged-account 403 from the service', async () => {
    signIn('LIBRARIAN')
    await expect(
      usersApi.createUser({
        fullName: 'New Librarian',
        email: 'adapter.librarian@example.com',
        password: 'password123',
        role: 'LIBRARIAN',
      }),
    ).rejects.toMatchObject({
      status: 403,
      response: {
        status: 403,
        data: { message: 'Only administrators can manage privileged accounts' },
      },
    })
  })

  it('convert duplicate emails into the Axios-compatible envelope', async () => {
    signIn()
    await expect(
      usersApi.createUser({
        fullName: 'Duplicate',
        email: 'demo.member01@example.com',
        password: 'password123',
        role: 'MEMBER',
      }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        status: 409,
        data: {
          status: 409,
          message: "User with email 'demo.member01@example.com' already exists",
          path: '/api/v1/users',
        },
      },
    })
  })

  it('create, update, get, and delete a member through the adapter', async () => {
    signIn()

    const created = await usersApi.createUser({
      fullName: 'Adapter Member',
      email: 'adapter.member@example.com',
      password: 'password123',
      phoneNumber: null,
      role: 'MEMBER',
      active: true,
    })
    expect(created).toMatchObject({
      fullName: 'Adapter Member',
      email: 'adapter.member@example.com',
      role: 'MEMBER',
      active: true,
    })
    expect(created).not.toHaveProperty('passwordHash')

    const updated = await usersApi.updateUser(created.id, {
      fullName: 'Adapter Member Updated',
      email: created.email,
      phoneNumber: null,
      role: 'MEMBER',
      active: false,
    })
    expect(updated).toMatchObject({ fullName: 'Adapter Member Updated', active: false })

    await expect(usersApi.getUser(created.id)).resolves.toMatchObject({
      id: created.id,
      fullName: 'Adapter Member Updated',
    })

    await usersApi.deleteUser(created.id)
    expect(readDb().users.some((user) => user.id === created.id)).toBe(false)
  })

  it('return 404 for a missing user', async () => {
    signIn()
    await expect(usersApi.getUser(999999)).rejects.toMatchObject({
      status: 404,
      response: {
        status: 404,
        data: { message: 'User not found with id 999999' },
      },
    })
  })
})
