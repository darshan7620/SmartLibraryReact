import { beforeEach, describe, expect, it } from 'vitest'
import {
  DuplicateResourceError,
  ForbiddenError,
  NotFoundError,
  ResourceInUseError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { verifyPassword } from '../lib/password.js'
import { bookRequestsRepository } from '../repositories/bookRequests.js'
import { loansRepository } from '../repositories/loans.js'
import { reservationsRepository } from '../repositories/reservations.js'
import { usersRepository } from '../repositories/users.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, mutate, readDb, writeDb } from '../storage/db.js'
import { clearSession, saveSession } from '../storage/session.js'
import * as userService from './userService.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)
const TIMESTAMP = '2026-12-05T10:00:00.000'

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

function signIn(role = 'LIBRARIAN') {
  const id = role === 'ADMIN' ? 15 : role === 'LIBRARIAN' ? 1 : 3
  saveSession({
    token: 'test-token',
    user: {
      id,
      fullName: `Test ${role}`,
      email: `test.${role.toLowerCase()}@example.com`,
      role,
      active: true,
    },
  })
}

function newMemberPayload(overrides = {}) {
  return {
    fullName: 'Jane Doe',
    email: 'jane.doe@example.com',
    password: 'secret-value',
    phoneNumber: '555-0199',
    role: 'MEMBER',
    active: true,
    ...overrides,
  }
}

async function createMember(overrides = {}) {
  return userService.createUser(newMemberPayload(overrides))
}

function referencesOf(userId) {
  const db = readDb()
  return {
    loans: db.loans.filter((loan) => loan.userId === userId),
    reservations: db.reservations.filter((reservation) => reservation.userId === userId),
    requests: db.bookRequests.filter(
      (request) => request.userId === userId || request.decidedById === userId,
    ),
  }
}

function seededUserSnapshot() {
  return readDb().users.map((user) => ({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    version: user.version,
    passwordHash: user.passwordHash,
    passwordSalt: user.passwordSalt,
    passwordIterations: user.passwordIterations,
  }))
}

beforeEach(async () => {
  clearSession()
  await seed()
})

describe('userService reads', () => {
  it('requires a staff session', async () => {
    await expect(userService.listUsers()).rejects.toBeInstanceOf(UnauthorizedError)
    await expect(userService.getUser(1)).rejects.toBeInstanceOf(UnauthorizedError)

    signIn('MEMBER')
    await expect(userService.listUsers()).rejects.toBeInstanceOf(ForbiddenError)
    await expect(userService.getUser(1)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('lists a Spring-compatible page without exposing password fields', async () => {
    signIn('LIBRARIAN')
    const page = await userService.listUsers({ page: 0, size: 5, sort: 'fullName,asc' })

    expect(page.content).toHaveLength(5)
    expect(page.totalElements).toBe(15)
    expect(page.totalPages).toBe(3)
    expect(page.first).toBe(true)
    expect(page.last).toBe(false)

    const user = page.content[0]
    expect(user).toMatchObject({
      id: expect.any(Number),
      fullName: expect.any(String),
      email: expect.any(String),
      role: expect.any(String),
      active: expect.any(Boolean),
      createdAt: expect.any(String),
      version: expect.any(Number),
    })
    expect(user).not.toHaveProperty('password')
    expect(user).not.toHaveProperty('passwordHash')
    expect(user).not.toHaveProperty('passwordSalt')
    expect(user).not.toHaveProperty('passwordIterations')

    const last = await userService.listUsers({ page: 2, size: 5, sort: 'fullName,asc' })
    expect(last.last).toBe(true)
  })

  it('filters by role and combined role/search', async () => {
    signIn('LIBRARIAN')

    const librarians = await userService.listUsers({ role: 'LIBRARIAN', size: 50 })
    expect(librarians.totalElements).toBe(2)
    expect(librarians.content.every((user) => user.role === 'LIBRARIAN')).toBe(true)

    const admins = await userService.listUsers({ role: 'ADMIN', size: 50 })
    expect(admins.totalElements).toBe(1)
    expect(admins.content[0].email).toBe('demo.admin@example.com')

    const combined = await userService.listUsers({ role: 'MEMBER', search: 'member12', size: 50 })
    expect(combined.totalElements).toBe(1)
    expect(combined.content[0].fullName).toBe('Elijah Amin')
  })

  it('searches full name and email case-insensitively and ignores blank terms', async () => {
    signIn('LIBRARIAN')

    const byName = await userService.listUsers({ search: 'BENNETT', size: 50 })
    expect(byName.totalElements).toBe(1)
    expect(byName.content[0].email).toBe('demo.librarian1@example.com')

    const byEmail = await userService.listUsers({ term: 'demo.member12', size: 50 })
    expect(byEmail.totalElements).toBe(1)
    expect(byEmail.content[0].fullName).toBe('Elijah Amin')

    const blank = await userService.listUsers({ search: '   ', size: 50 })
    expect(blank.totalElements).toBe(15)
  })

  it('rejects an invalid role filter', async () => {
    signIn('LIBRARIAN')
    await expect(userService.listUsers({ role: 'STUDENT' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })

  it('returns a single user response and a 404 for a missing id', async () => {
    signIn('LIBRARIAN')
    const stored = readDb().users[0]

    await expect(userService.getUser(stored.id)).resolves.toEqual({
      id: stored.id,
      fullName: stored.fullName,
      email: stored.email,
      phoneNumber: stored.phoneNumber,
      role: stored.role,
      active: stored.active,
      createdAt: stored.createdAt,
      version: stored.version,
    })
    await expect(userService.getUser(999999)).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('userService creation', () => {
  it('hashes the password and returns a safe profile', async () => {
    signIn('LIBRARIAN')

    const created = await userService.createUser(
      newMemberPayload({
        fullName: '  Jane Doe  ',
        email: '  jane.doe@example.com  ',
        phoneNumber: '',
      }),
    )

    expect(created).toMatchObject({
      id: 16,
      fullName: 'Jane Doe',
      email: 'jane.doe@example.com',
      phoneNumber: null,
      role: 'MEMBER',
      active: true,
      version: 0,
    })
    expect(created).not.toHaveProperty('password')
    expect(created).not.toHaveProperty('passwordHash')

    const stored = readDb().users.find((user) => user.id === created.id)
    expect(stored).not.toHaveProperty('password')
    expect(stored.passwordHash).toEqual(expect.any(String))
    expect(stored.passwordSalt).toEqual(expect.any(String))
    expect(stored.passwordIterations).toBeGreaterThan(0)
    await expect(verifyPassword('secret-value', stored)).resolves.toBe(true)
    await expect(verifyPassword('wrong-value', stored)).resolves.toBe(false)
  })

  it('defaults active to true and honours an explicit false', async () => {
    signIn('LIBRARIAN')

    const defaulted = await createMember({ email: 'defaulted@example.com', active: null })
    expect(defaulted.active).toBe(true)

    const inactive = await createMember({ email: 'inactive@example.com', active: false })
    expect(inactive.active).toBe(false)
  })

  it('rejects duplicate emails with the backend message', async () => {
    signIn('LIBRARIAN')

    await expect(
      createMember({ email: 'demo.member01@example.com' }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
    await expect(
      createMember({ email: 'demo.member01@example.com' }),
    ).rejects.toMatchObject({
      status: 409,
      message: "User with email 'demo.member01@example.com' already exists",
    })
  })

  it('validates the create DTO limits', async () => {
    signIn('LIBRARIAN')

    await expect(
      userService.createUser({ fullName: 'No Password', email: 'nopw@example.com', role: 'MEMBER' }),
    ).rejects.toMatchObject({
      status: 400,
      validationErrors: expect.arrayContaining([
        expect.objectContaining({ field: 'password' }),
      ]),
    })
    await expect(createMember({ password: 'short' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createMember({ email: 'not-an-email' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createMember({ fullName: 'x'.repeat(121) })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(createMember({ phoneNumber: 'x'.repeat(31) })).rejects.toBeInstanceOf(
      ValidationError,
    )
    await expect(createMember({ role: 'STUDENT' })).rejects.toBeInstanceOf(ValidationError)
  })

  it('lets a librarian create members but not privileged accounts', async () => {
    signIn('LIBRARIAN')

    const member = await createMember({ email: 'staff-created@example.com' })
    expect(member.role).toBe('MEMBER')

    await expect(
      createMember({ email: 'librarian-created@example.com', role: 'LIBRARIAN' }),
    ).rejects.toMatchObject({
      status: 403,
      message: 'Only administrators can manage privileged accounts',
    })
    await expect(
      createMember({ email: 'admin-created@example.com', role: 'ADMIN' }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(readDb().users.some((user) => user.email === 'librarian-created@example.com')).toBe(
      false,
    )
  })

  it('lets an administrator create privileged accounts', async () => {
    signIn('ADMIN')

    const librarian = await createMember({
      fullName: 'New Librarian',
      email: 'new.librarian@example.com',
      role: 'LIBRARIAN',
      active: false,
    })
    expect(librarian).toMatchObject({ role: 'LIBRARIAN', active: false })
    expect(readDb().users.find((user) => user.id === librarian.id).role).toBe('LIBRARIAN')
  })
})

describe('userService updates', () => {
  it('updates profile fields, keeps the password, and increments the version', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()
    const before = readDb().users.find((user) => user.id === created.id)

    const updated = await userService.updateUser(created.id, {
      fullName: '  Jane Updated  ',
      email: '  jane.updated@example.com  ',
      phoneNumber: '555-0100',
      role: 'MEMBER',
      active: false,
      password: 'attempted-change',
    })

    expect(updated).toMatchObject({
      id: created.id,
      fullName: 'Jane Updated',
      email: 'jane.updated@example.com',
      phoneNumber: '555-0100',
      role: 'MEMBER',
      active: false,
      createdAt: created.createdAt,
      version: 1,
    })
    expect(updated).not.toHaveProperty('password')
    expect(updated).not.toHaveProperty('passwordHash')

    const stored = readDb().users.find((user) => user.id === created.id)
    expect(stored.passwordHash).toBe(before.passwordHash)
    expect(stored.passwordSalt).toBe(before.passwordSalt)
    expect(stored.passwordIterations).toBe(before.passwordIterations)
    await expect(verifyPassword('secret-value', stored)).resolves.toBe(true)
    await expect(verifyPassword('attempted-change', stored)).resolves.toBe(false)
  })

  it('leaves active unchanged when the field is omitted', async () => {
    signIn('LIBRARIAN')
    const created = await createMember({ active: false })

    const updated = await userService.updateUser(created.id, {
      fullName: 'Still Inactive',
      email: created.email,
      phoneNumber: null,
      role: 'MEMBER',
    })

    expect(updated.active).toBe(false)
  })

  it('rejects a duplicate email on update', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()

    await expect(
      userService.updateUser(created.id, {
        fullName: 'Duplicate Email',
        email: 'demo.member02@example.com',
        role: 'MEMBER',
      }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)
  })

  it('validates the update DTO and reports a missing user', async () => {
    signIn('LIBRARIAN')

    await expect(
      userService.updateUser(1, { fullName: '', email: 'bad', role: 'MEMBER' }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(
      userService.updateUser(999999, {
        fullName: 'Missing',
        email: 'missing@example.com',
        role: 'MEMBER',
      }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('lets a librarian edit members but not promote them', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()

    const updated = await userService.updateUser(created.id, {
      fullName: 'Edited Member',
      email: created.email,
      role: 'MEMBER',
    })
    expect(updated.fullName).toBe('Edited Member')

    await expect(
      userService.updateUser(created.id, {
        fullName: 'Promoted',
        email: created.email,
        role: 'LIBRARIAN',
      }),
    ).rejects.toMatchObject({
      status: 403,
      message: 'Only administrators can manage privileged accounts',
    })
    expect(readDb().users.find((user) => user.id === created.id).role).toBe('MEMBER')
  })

  it('does not let a librarian edit or demote a privileged account', async () => {
    signIn('LIBRARIAN')
    const librarian = readDb().users.find((user) => user.role === 'LIBRARIAN')

    await expect(
      userService.updateUser(librarian.id, {
        fullName: librarian.fullName,
        email: librarian.email,
        role: 'MEMBER',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
    expect(readDb().users.find((user) => user.id === librarian.id).role).toBe('LIBRARIAN')
  })

  it('lets an administrator edit privileged accounts', async () => {
    signIn('ADMIN')
    const librarian = readDb().users.find((user) => user.role === 'LIBRARIAN')

    const updated = await userService.updateUser(librarian.id, {
      fullName: 'Renamed Librarian',
      email: librarian.email,
      phoneNumber: librarian.phoneNumber,
      role: 'LIBRARIAN',
      active: true,
    })
    expect(updated.fullName).toBe('Renamed Librarian')
    expect(updated.version).toBe(librarian.version + 1)
  })

  it('keeps seeded demo accounts and their password hashes intact', async () => {
    signIn('ADMIN')
    const before = seededUserSnapshot()
    const seeded = readDb().users.find((user) => user.email === 'demo.member01@example.com')

    const updated = await userService.updateUser(seeded.id, {
      fullName: 'Ava Mitchell Updated',
      email: seeded.email,
      phoneNumber: seeded.phoneNumber,
      role: seeded.role,
      active: seeded.active,
    })
    expect(updated.fullName).toBe('Ava Mitchell Updated')

    const after = seededUserSnapshot()
    const changed = after.find((user) => user.id === seeded.id)
    expect(changed.passwordHash).toBe(seeded.passwordHash)
    expect(changed.passwordSalt).toBe(seeded.passwordSalt)
    expect(changed.passwordIterations).toBe(seeded.passwordIterations)
    expect(after.filter((user) => user.id !== seeded.id)).toEqual(
      before.filter((user) => user.id !== seeded.id),
    )
    expect(readDb().users).toHaveLength(15)
  })
})

describe('userService deletion', () => {
  it('deletes an unreferenced user and then reports 404', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()

    await userService.deleteUser(created.id)
    expect(readDb().users.some((user) => user.id === created.id)).toBe(false)
    await expect(userService.getUser(created.id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('refuses to delete a user referenced by a loan', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()
    mutate((draft) => {
      loansRepository.insert(draft, {
        userId: created.id,
        bookCopyId: 1,
        issueDate: '2026-12-01',
        dueDate: '2026-12-15',
        status: 'ACTIVE',
        createdAt: TIMESTAMP,
      })
    })

    await expect(userService.deleteUser(created.id)).rejects.toBeInstanceOf(ResourceInUseError)
    await expect(userService.deleteUser(created.id)).rejects.toMatchObject({
      status: 409,
      message: `User ${created.id} cannot be deleted because loans reference it`,
    })
    expect(readDb().users.some((user) => user.id === created.id)).toBe(true)
  })

  it('refuses to delete a user referenced by a reservation', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()
    mutate((draft) => {
      reservationsRepository.insert(draft, {
        userId: created.id,
        bookId: 1,
        reservationDate: TIMESTAMP,
        status: 'WAITING',
        queuePosition: 1,
        expiresAt: null,
      })
    })

    await expect(userService.deleteUser(created.id)).rejects.toMatchObject({
      status: 409,
      message: `User ${created.id} cannot be deleted because reservations reference it`,
    })
  })

  it('refuses to delete a user referenced by a book request', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()
    mutate((draft) => {
      bookRequestsRepository.insert(draft, {
        userId: created.id,
        bookId: 1,
        status: 'PENDING',
        requestedAt: TIMESTAMP,
      })
    })

    await expect(userService.deleteUser(created.id)).rejects.toMatchObject({
      status: 409,
      message: `User ${created.id} cannot be deleted because book requests reference it`,
    })
  })

  it('refuses to delete a user referenced as a request decider', async () => {
    signIn('LIBRARIAN')
    const created = await createMember()
    mutate((draft) => {
      bookRequestsRepository.insert(draft, {
        userId: 3,
        bookId: 1,
        status: 'APPROVED',
        requestedAt: TIMESTAMP,
        decidedAt: TIMESTAMP,
        decidedById: created.id,
        decisionNote: 'Approved',
      })
    })

    await expect(userService.deleteUser(created.id)).rejects.toMatchObject({
      status: 409,
      message: `User ${created.id} cannot be deleted because book requests reference it`,
    })
  })

  it('does not let a librarian delete a privileged account', async () => {
    signIn('LIBRARIAN')
    const librarian = readDb().users.find((user) => user.role === 'LIBRARIAN')

    await expect(userService.deleteUser(librarian.id)).rejects.toMatchObject({
      status: 403,
      message: 'Only administrators can manage privileged accounts',
    })
    expect(readDb().users.some((user) => user.id === librarian.id)).toBe(true)
  })

  it('lets an administrator delete a privileged account', async () => {
    signIn('ADMIN')
    const created = await createMember({
      email: 'temporary.librarian@example.com',
      role: 'LIBRARIAN',
    })

    await userService.deleteUser(created.id)
    expect(readDb().users.some((user) => user.id === created.id)).toBe(false)
  })

  it('keeps seeded demo accounts when a referenced account cannot be deleted', async () => {
    signIn('ADMIN')
    const referenced = readDb().users.find(
      (user) => referencesOf(user.id).loans.length > 0,
    )
    expect(referenced).toBeTruthy()
    const before = seededUserSnapshot()

    await expect(userService.deleteUser(referenced.id)).rejects.toBeInstanceOf(
      ResourceInUseError,
    )
    expect(seededUserSnapshot()).toEqual(before)
  })
})

describe('userService persistence', () => {
  it('persists create, update, and delete across a fresh read', async () => {
    signIn('LIBRARIAN')
    const created = await createMember({ email: 'persisted@example.com' })
    expect(readDb().users.find((user) => user.id === created.id).email).toBe(
      'persisted@example.com',
    )

    await userService.updateUser(created.id, {
      fullName: 'Persisted Update',
      email: 'persisted@example.com',
      role: 'MEMBER',
    })
    expect(readDb().users.find((user) => user.id === created.id).fullName).toBe(
      'Persisted Update',
    )

    await userService.deleteUser(created.id)
    expect(usersRepository.findById(readDb(), created.id)).toBeNull()
  })
})
