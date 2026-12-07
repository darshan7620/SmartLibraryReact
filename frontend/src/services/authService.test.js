import { beforeEach, describe, expect, it } from 'vitest'
import {
  DuplicateResourceError,
  ForbiddenError,
  InvalidReferenceError,
  UnauthorizedError,
  ValidationError,
} from '../lib/errors.js'
import { verifyPassword } from '../lib/password.js'
import { usersRepository } from '../repositories/users.js'
import { buildSeedDocument } from '../storage/seed.js'
import { clearDb, readDb, writeDb } from '../storage/db.js'
import { createSession, getSession, saveSession } from '../storage/session.js'
import * as authService from './authService.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)
const DEMO_PASSWORD = 'Demo123!'

async function seed() {
  const document = await buildSeedDocument({ now: NOW, iterations: 1 })
  clearDb()
  writeDb(document)
}

beforeEach(async () => {
  await seed()
})

describe('authService login', () => {
  it.each([
    ['MEMBER', 'demo.member01@example.com'],
    ['LIBRARIAN', 'demo.librarian1@example.com'],
    ['ADMIN', 'demo.admin@example.com'],
  ])('signs in a seeded %s account with the demo password', async (role, email) => {
    const result = await authService.login({ email, password: DEMO_PASSWORD })

    expect(result.token).toEqual(expect.any(String))
    expect(result.token).not.toContain('.')
    expect(result.tokenType).toBe('Bearer')
    expect(result.expiresIn).toBeGreaterThan(0)
    expect(result.user).toMatchObject({ email, role, active: true })
    expect(result.user).not.toHaveProperty('passwordHash')
    expect(result.user).not.toHaveProperty('passwordSalt')
    expect(result.user).not.toHaveProperty('passwordIterations')
    expect(JSON.stringify(result)).not.toContain(DEMO_PASSWORD)
  })

  it('accepts a matching expected role', async () => {
    await expect(
      authService.login({
        email: 'demo.admin@example.com',
        password: DEMO_PASSWORD,
        expectedRole: 'admin',
      }),
    ).resolves.toMatchObject({ user: { role: 'ADMIN' } })
  })

  it('rejects wrong passwords and unknown emails with the same generic message', async () => {
    await expect(
      authService.login({ email: 'demo.member01@example.com', password: 'wrong-password' }),
    ).rejects.toThrow(UnauthorizedError)
    await expect(
      authService.login({ email: 'nobody@example.com', password: DEMO_PASSWORD }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid email or password' })
  })

  it('rejects inactive accounts', async () => {
    const db = readDb()
    const user = usersRepository.findByEmail(db, 'demo.member01@example.com')
    usersRepository.update(db, user.id, { active: false })
    writeDb(db)

    await expect(
      authService.login({ email: user.email, password: DEMO_PASSWORD }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid email or password' })
  })

  it('rejects a portal role mismatch with the portal guidance message', async () => {
    await expect(
      authService.login({
        email: 'demo.librarian1@example.com',
        password: DEMO_PASSWORD,
        expectedRole: 'ADMIN',
      }),
    ).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining('only accepts ADMIN accounts'),
    })
    await expect(
      authService.login({
        email: 'demo.librarian1@example.com',
        password: DEMO_PASSWORD,
        expectedRole: 'ADMIN',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('returns 400 for an unknown expected role', async () => {
    await expect(
      authService.login({
        email: 'demo.member01@example.com',
        password: DEMO_PASSWORD,
        expectedRole: 'WIZARD',
      }),
    ).rejects.toMatchObject({ status: 400 })
    await expect(
      authService.login({
        email: 'demo.member01@example.com',
        password: DEMO_PASSWORD,
        expectedRole: 'WIZARD',
      }),
    ).rejects.toBeInstanceOf(InvalidReferenceError)
  })

  it('validates the credentials payload', async () => {
    await expect(authService.login({ email: 'not-an-email', password: '' })).rejects.toMatchObject({
      status: 400,
    })
    await expect(authService.login({ email: 'not-an-email', password: '' })).rejects.toBeInstanceOf(
      ValidationError,
    )
  })
})

describe('authService register', () => {
  it('creates an active MEMBER with a PBKDF2 hash and no plaintext password', async () => {
    const created = await authService.register({
      fullName: '  New Reader  ',
      email: '  reader@example.com ',
      password: 'reader-pass-123',
      phoneNumber: '555-7777',
      role: 'ADMIN',
    })

    expect(created).toMatchObject({
      id: 16,
      fullName: 'New Reader',
      email: 'reader@example.com',
      phoneNumber: '555-7777',
      role: 'MEMBER',
      active: true,
    })
    expect(created).not.toHaveProperty('passwordHash')

    const stored = usersRepository.findByEmail(readDb(), 'reader@example.com')
    expect(stored.role).toBe('MEMBER')
    expect(stored).not.toHaveProperty('password')
    expect(stored.passwordIterations).toBeGreaterThan(1)
    expect(JSON.stringify(stored)).not.toContain('reader-pass-123')
    await expect(verifyPassword('reader-pass-123', stored)).resolves.toBe(true)

    await expect(
      authService.login({ email: 'reader@example.com', password: 'reader-pass-123' }),
    ).resolves.toMatchObject({ user: { role: 'MEMBER' } })
  })

  it('rejects a duplicate email without touching the existing user', async () => {
    const before = usersRepository.findByEmail(readDb(), 'demo.member01@example.com')

    await expect(
      authService.register({
        fullName: 'Duplicate Reader',
        email: 'demo.member01@example.com',
        password: 'another-password',
      }),
    ).rejects.toBeInstanceOf(DuplicateResourceError)

    const after = usersRepository.findByEmail(readDb(), 'demo.member01@example.com')
    expect(after).toEqual(before)
  })

  it('validates the registration payload', async () => {
    await expect(
      authService.register({
        fullName: '',
        email: 'bad',
        password: 'short',
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('authService current session', () => {
  it('returns the safe profile for a persisted session', async () => {
    const login = await authService.login({
      email: 'demo.librarian1@example.com',
      password: DEMO_PASSWORD,
    })
    saveSession(login)

    await expect(authService.me()).resolves.toMatchObject({
      id: 1,
      email: 'demo.librarian1@example.com',
      role: 'LIBRARIAN',
      active: true,
    })
  })

  it('rejects when the session is missing or expired', async () => {
    await expect(authService.me()).rejects.toMatchObject({ status: 401 })

    const user = await authService.login({
      email: 'demo.member01@example.com',
      password: DEMO_PASSWORD,
    })
    const expired = createSession(user.user, {
      now: new Date(Date.now() - 2 * 60 * 60 * 1000),
    })
    saveSession(expired)
    expect(getSession()).toBeNull()

    await expect(authService.me()).rejects.toMatchObject({ status: 401 })
  })

  it('rejects a session whose user has been deactivated', async () => {
    const login = await authService.login({
      email: 'demo.member01@example.com',
      password: DEMO_PASSWORD,
    })
    saveSession(login)

    const db = readDb()
    usersRepository.update(db, login.user.id, { active: false })
    writeDb(db)

    await expect(authService.me()).rejects.toMatchObject({ status: 401 })
  })
})
