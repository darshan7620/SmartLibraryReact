import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearDb,
  initializeDb,
  isInitialized,
  mutate,
  readDb,
  resetDb,
  subscribe,
  writeDb,
} from './db.js'
import { buildSeedDocument } from './seed.js'
import { DB_BACKUP_KEY, DB_KEY } from './keys.js'
import { applyMigrations, migrationPlan } from './migrations.js'
import {
  StorageCorruptionError,
  StorageQuotaError,
  UnsupportedSchemaVersionError,
} from '../lib/errors.js'

const NOW = new Date(2026, 11, 5, 9, 0, 0)

function seed(options = {}) {
  return buildSeedDocument({ now: NOW, iterations: 1, ...options })
}

function seedLater() {
  return buildSeedDocument({ now: new Date(2026, 11, 6, 9, 0, 0), iterations: 1 })
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('storage initialization', () => {
  it('seeds once when the database is absent and reads it back', async () => {
    expect(isInitialized()).toBe(false)
    const created = await initializeDb({ seed })
    expect(isInitialized()).toBe(true)
    expect(created.users).toHaveLength(15)
    expect(created.counters).toEqual({
      user: 15,
      category: 12,
      book: 50,
      bookCopy: 173,
      loan: 40,
      fine: 10,
      reservation: 24,
      bookRequest: 13,
    })

    const raw = JSON.parse(window.localStorage.getItem(DB_KEY))
    expect(raw.schemaVersion).toBe(1)
    expect(raw.users).toHaveLength(15)

    const reread = readDb()
    expect(reread.counters).toEqual(created.counters)
    expect(reread.users[0].email).toBe('demo.librarian1@example.com')
  })

  it('returns a deep clone so callers cannot mutate stored data by accident', async () => {
    await initializeDb({ seed })
    const first = readDb()
    first.users[0].fullName = 'Mutated externally'
    first.counters.user = 999
    const second = readDb()
    expect(second.users[0].fullName).toBe('Olivia Bennett')
    expect(second.counters.user).toBe(15)
  })

  it('does not reseed or overwrite an existing database', async () => {
    await initializeDb({ seed })
    const originalRaw = window.localStorage.getItem(DB_KEY)
    mutate((draft) => {
      draft.users[0].fullName = 'Changed by user'
    })

    const mustNotRun = vi.fn(() => {
      throw new Error('seed must not run when the database exists')
    })
    const result = await initializeDb({ seed: mustNotRun })
    expect(mustNotRun).not.toHaveBeenCalled()
    expect(result.users[0].fullName).toBe('Changed by user')
    expect(window.localStorage.getItem(DB_KEY)).not.toBe(originalRaw)
    expect(readDb().users[0].fullName).toBe('Changed by user')
  })

  it('survives a simulated refresh without regenerating data', async () => {
    await initializeDb({ seed })
    mutate((draft) => {
      draft.books[0].title = 'Persisted Title'
    })
    const before = window.localStorage.getItem(DB_KEY)

    // A refresh clears module state but keeps Local Storage; reading again must
    // return exactly the saved document rather than a new seed.
    const afterRefresh = readDb()
    expect(afterRefresh.books[0].title).toBe('Persisted Title')
    expect(window.localStorage.getItem(DB_KEY)).toBe(before)
  })
})

describe('storage transactions', () => {
  it('rolls back a mutate callback that throws', async () => {
    await initializeDb({ seed })
    const before = window.localStorage.getItem(DB_KEY)
    expect(() =>
      mutate((draft) => {
        draft.users[0].fullName = 'Should not persist'
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(window.localStorage.getItem(DB_KEY)).toBe(before)
    expect(readDb().users[0].fullName).toBe('Olivia Bennett')
  })

  it('rejects invalid references without writing', async () => {
    await initializeDb({ seed })
    const before = window.localStorage.getItem(DB_KEY)
    expect(() =>
      mutate((draft) => {
        draft.books[0].categoryId = 9999
      }),
    ).toThrow(StorageCorruptionError)
    expect(window.localStorage.getItem(DB_KEY)).toBe(before)
  })

  it('rejects duplicate ids without writing', async () => {
    await initializeDb({ seed })
    const before = window.localStorage.getItem(DB_KEY)
    expect(() =>
      mutate((draft) => {
        draft.users.push({ ...draft.users[0] })
      }),
    ).toThrow(/duplicate id 1/)
    expect(window.localStorage.getItem(DB_KEY)).toBe(before)
  })

  it('reports quota failures as a controlled error and keeps the old document', async () => {
    await initializeDb({ seed })
    const before = window.localStorage.getItem(DB_KEY)
    const spy = vi.spyOn(window.Storage.prototype, 'setItem').mockImplementation(() => {
      const error = new Error('quota')
      error.name = 'QuotaExceededError'
      throw error
    })
    try {
      expect(() =>
        mutate((draft) => {
          draft.users[0].fullName = 'No room'
        }),
      ).toThrow(StorageQuotaError)
    } finally {
      spy.mockRestore()
    }
    expect(window.localStorage.getItem(DB_KEY)).toBe(before)
  })

  it('notifies subscribers until they unsubscribe', async () => {
    await initializeDb({ seed })
    const types = []
    const unsubscribe = subscribe((event) => types.push(event.type))
    mutate((draft) => {
      draft.categories[0].description = 'Notified'
    })
    expect(types).toContain('local')
    const count = types.length
    unsubscribe()
    mutate((draft) => {
      draft.categories[0].description = 'No subscriber'
    })
    expect(types).toHaveLength(count)
  })

  it('writeDb validates the whole document before saving', async () => {
    await initializeDb({ seed })
    const document = readDb()
    document.users[0].role = 'NOT_A_ROLE'
    expect(() => writeDb(document)).toThrow(StorageCorruptionError)
    expect(readDb().users[0].role).toBe('LIBRARIAN')
  })
})

describe('storage recovery and versioning', () => {
  it('restores a corrupt primary document from the backup', async () => {
    await initializeDb({ seed })
    const good = window.localStorage.getItem(DB_KEY)
    window.localStorage.setItem(DB_BACKUP_KEY, good)
    window.localStorage.setItem(DB_KEY, '{not valid json')

    const recovered = readDb()
    expect(recovered.users).toHaveLength(15)
    expect(JSON.parse(window.localStorage.getItem(DB_KEY)).users).toHaveLength(15)
  })

  it('throws and preserves a corrupt primary document when no backup exists', async () => {
    await initializeDb({ seed })
    window.localStorage.setItem(DB_KEY, '{not valid json')
    expect(() => readDb()).toThrow(StorageCorruptionError)
    expect(window.localStorage.getItem(DB_KEY)).toBe('{not valid json')
  })

  it('refuses a document written by a newer schema version', async () => {
    window.localStorage.setItem(
      DB_KEY,
      JSON.stringify({ schemaVersion: 99, counters: {}, users: [] }),
    )
    expect(() => readDb()).toThrow(UnsupportedSchemaVersionError)
  })

  it('applies ordered schema migrations and rejects missing steps', async () => {
    const document = await seed()
    const migrations = [
      {
        from: 1,
        to: 2,
        migrate: (draft) => {
          draft.migrated = true
          return draft
        },
      },
      {
        from: 2,
        to: 3,
        migrate: (draft) => {
          draft.second = true
          return draft
        },
      },
    ]

    const migrated = applyMigrations(document, { toVersion: 3, available: migrations })
    expect(migrated.schemaVersion).toBe(3)
    expect(migrated.migrated).toBe(true)
    expect(migrated.second).toBe(true)
    expect(document.schemaVersion).toBe(1)

    expect(() => migrationPlan(1, 3, [migrations[0]])).toThrow(/No migration/)
    expect(() => migrationPlan(5, 3, migrations)).toThrow(UnsupportedSchemaVersionError)
  })

  it('resets only on explicit request and keeps the previous document as backup', async () => {
    await initializeDb({ seed })
    mutate((draft) => {
      draft.users[0].fullName = 'Before reset'
    })
    const reset = await resetDb({ seed: seedLater })
    expect(reset.seededAt).toBe(new Date(2026, 11, 6, 9, 0, 0).toISOString())
    const backup = JSON.parse(window.localStorage.getItem(DB_BACKUP_KEY))
    expect(backup.users[0].fullName).toBe('Before reset')
  })

  it('clears the database and backup on request', async () => {
    await initializeDb({ seed })
    window.localStorage.setItem(DB_BACKUP_KEY, 'backup')
    clearDb()
    expect(window.localStorage.getItem(DB_KEY)).toBeNull()
    expect(window.localStorage.getItem(DB_BACKUP_KEY)).toBeNull()
    expect(isInitialized()).toBe(false)
  })
})
