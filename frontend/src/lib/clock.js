/**
 * Single clock/date utility for the browser data layer.
 *
 * The old backend stored `LocalDate`/`LocalDateTime` values, which have no time
 * zone. To keep the same wall-clock meaning after migration, date-time values
 * are stored as local ISO strings without a `Z` suffix (for example
 * `2026-12-05T10:00:00.000`). Date-only values use `YYYY-MM-DD`.
 */

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/

function pad(value, length = 2) {
  return String(value).padStart(length, '0')
}

export function now() {
  return new Date()
}

export function startOfDay(value) {
  const date = toDate(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(value, days) {
  const date = toDate(value)
  const result = new Date(date.getTime())
  result.setDate(result.getDate() + Number(days))
  return result
}

export function addHours(value, hours) {
  // Wall-clock arithmetic, matching java.time.LocalDateTime.plusHours: adding
  // one hour across a DST boundary moves the local clock by one hour.
  const date = toDate(value)
  const result = new Date(date.getTime())
  result.setHours(result.getHours() + Number(hours))
  return result
}

export function addMinutes(value, minutes) {
  const date = toDate(value)
  const result = new Date(date.getTime())
  result.setMinutes(result.getMinutes() + Number(minutes))
  return result
}

/** Format a Date as a local `YYYY-MM-DD` date. */
export function toDateOnly(value) {
  const date = toDate(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Format a Date as a local `YYYY-MM-DDTHH:mm:ss.SSS` date-time. Milliseconds are
 * always included so the value round-trips through `new Date()`.
 */
export function toLocalDateTime(value) {
  const date = toDate(value)
  return (
    `${toDateOnly(date)}T` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `.${pad(date.getMilliseconds(), 3)}`
  )
}

/** Alias used by seed code and tests for readability. */
export const toLocalDateTimeString = toLocalDateTime

/** Parse a `YYYY-MM-DD` string into a local-midnight Date. */
export function parseDateOnly(value) {
  if (value instanceof Date) {
    return startOfDay(value)
  }
  if (typeof value !== 'string') {
    return null
  }
  const match = DATE_ONLY_PATTERN.exec(value)
  if (!match) {
    return null
  }
  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null
  }
  return date
}

/**
 * Parse a local or offset date-time string. Zone-less values are interpreted as
 * local time, matching `LocalDateTime` serialization.
 */
export function parseDateTime(value) {
  if (value instanceof Date) {
    return new Date(value.getTime())
  }
  if (typeof value !== 'string' || !DATE_TIME_PATTERN.test(value)) {
    return null
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function toDate(value) {
  if (value instanceof Date) {
    return value
  }
  if (typeof value === 'string') {
    const parsed = parseDateTime(value) ?? parseDateOnly(value)
    if (parsed) {
      return parsed
    }
  }
  if (typeof value === 'number') {
    return new Date(value)
  }
  return new Date()
}

export function isDateOnlyString(value) {
  return typeof value === 'string' && parseDateOnly(value) !== null
}

export function isDateTimeString(value) {
  return typeof value === 'string' && parseDateTime(value) !== null
}

/**
 * Whole-day difference between two date-only values (`to - from`). Uses UTC
 * arithmetic so a daylight-saving transition cannot turn 1 day into 0 or 2.
 */
export function daysBetweenDateOnly(from, to) {
  const fromDate = parseDateOnly(from)
  const toDate = parseDateOnly(to)
  if (!fromDate || !toDate) {
    return NaN
  }
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate())
  const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate())
  return Math.round((toUtc - fromUtc) / (24 * 60 * 60 * 1000))
}

export function isAfterDateOnly(value, reference) {
  const left = parseDateOnly(value)
  const right = parseDateOnly(reference)
  if (!left || !right) {
    return false
  }
  return left.getTime() > right.getTime()
}

export function isAfterDateTime(value, reference) {
  const left = parseDateTime(value)
  const right = parseDateTime(reference)
  if (!left || !right) {
    return false
  }
  return left.getTime() > right.getTime()
}

/** Build a local Date at a specific wall-clock time on a date-only string. */
export function atLocalTime(dateOnlyValue, hours = 0, minutes = 0, seconds = 0) {
  const date = parseDateOnly(dateOnlyValue)
  if (!date) {
    return null
  }
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, seconds, 0)
}
