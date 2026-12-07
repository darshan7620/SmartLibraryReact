const CURRENCY = 'USD'

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/

/**
 * Parse an API date/time consistently. Date-only values ("2026-10-26") are
 * interpreted in local time so they do not shift a day across time zones.
 */
function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value === 'string' && dateOnlyPattern.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatDate(value) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(value) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Monetary values come from the backend as BigDecimal; the currency is not specified by the API. */
export function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '—'
  const amount = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(amount)) return '—'
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: CURRENCY,
  }).format(amount)
}

export function formatLabel(value) {
  if (!value) return '—'
  return String(value)
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function formatCount(value) {
  if (value === null || value === undefined) return '0'
  return new Intl.NumberFormat().format(value)
}
