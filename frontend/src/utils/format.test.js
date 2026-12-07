import { describe, it, expect } from 'vitest'
import { formatDate, formatDateTime, formatLabel, formatCurrency } from './format.js'

describe('format utilities', () => {
  it('formats a date-only string without shifting the day', () => {
    const formatted = formatDate('2026-02-03')
    expect(formatted).toContain('2026')
    expect(formatted).toContain('3')
  })

  it('returns an em dash for missing values', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDateTime(undefined)).toBe('—')
    expect(formatCurrency(null)).toBe('—')
    expect(formatLabel('')).toBe('—')
  })

  it('turns enum values into readable labels', () => {
    expect(formatLabel('READY_FOR_PICKUP')).toBe('Ready For Pickup')
    expect(formatLabel('ACTIVE')).toBe('Active')
  })

  it('formats monetary amounts with two decimals', () => {
    expect(formatCurrency(1.5)).toContain('1.50')
  })
})
