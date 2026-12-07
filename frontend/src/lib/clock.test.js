import { describe, expect, it } from 'vitest'
import {
  addDays,
  addHours,
  atLocalTime,
  daysBetweenDateOnly,
  isAfterDateOnly,
  isAfterDateTime,
  parseDateOnly,
  parseDateTime,
  toDateOnly,
  toLocalDateTime,
} from './clock.js'

describe('clock helpers', () => {
  it('formats and parses local date-only and date-time values', () => {
    const date = new Date(2026, 11, 5, 9, 7, 3, 42)
    expect(toDateOnly(date)).toBe('2026-12-05')
    expect(toLocalDateTime(date)).toBe('2026-12-05T09:07:03.042')
    expect(toDateOnly(parseDateOnly('2026-12-05'))).toBe('2026-12-05')
    expect(toLocalDateTime(parseDateTime('2026-12-05T09:07:03.042'))).toBe(
      '2026-12-05T09:07:03.042',
    )
  })

  it('rejects invalid date-only values', () => {
    expect(parseDateOnly('2026-02-30')).toBeNull()
    expect(parseDateOnly('05/12/2026')).toBeNull()
    expect(parseDateOnly('')).toBeNull()
    expect(parseDateOnly('2024-02-29')).not.toBeNull()
    expect(parseDateTime('not-a-date')).toBeNull()
  })

  it('adds days and hours using calendar arithmetic', () => {
    expect(toDateOnly(addDays('2026-12-31', 1))).toBe('2027-01-01')
    expect(toDateOnly(addDays('2024-02-28', 1))).toBe('2024-02-29')
    expect(toLocalDateTime(addHours('2026-12-05T23:30:00.000', 1))).toBe(
      '2026-12-06T00:30:00.000',
    )
  })

  it('computes whole-day differences and comparisons', () => {
    expect(daysBetweenDateOnly('2026-12-01', '2026-12-05')).toBe(4)
    expect(daysBetweenDateOnly('2026-12-05', '2026-12-01')).toBe(-4)
    expect(daysBetweenDateOnly('not-a-date', '2026-12-01')).toBeNaN()
    expect(isAfterDateOnly('2026-12-06', '2026-12-05')).toBe(true)
    expect(isAfterDateOnly('2026-12-05', '2026-12-05')).toBe(false)
    expect(isAfterDateTime('2026-12-05T10:00:00.000', '2026-12-05T09:00:00.000')).toBe(true)
  })

  it('builds a local time on a date-only value', () => {
    const date = atLocalTime('2026-12-05', 10, 0, 0)
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(11)
    expect(date.getDate()).toBe(5)
    expect(date.getHours()).toBe(10)
  })
})
