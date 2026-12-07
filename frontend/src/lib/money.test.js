import { describe, expect, it } from 'vitest'
import { calculateFine, roundHalfUp, roundMoney, sumMoney } from './money.js'

describe('money helpers', () => {
  it('rounds half away from zero to two decimals', () => {
    expect(roundMoney(1.005)).toBe(1.01)
    expect(roundMoney(2.675)).toBe(2.68)
    expect(roundMoney(1.004)).toBe(1)
    expect(roundMoney(-1.005)).toBe(-1.01)
    expect(roundHalfUp(1.2345, 3)).toBe(1.235)
  })

  it('calculates the demo fine policy and never returns a negative amount', () => {
    expect(calculateFine(3)).toBe(1.5)
    expect(calculateFine(0)).toBe(0)
    expect(calculateFine(-2)).toBe(0)
    expect(calculateFine(7, 0.5)).toBe(3.5)
  })

  it('sums monetary values without floating-point noise', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3)
    expect(sumMoney([1.1, 2.2, 3.3])).toBe(6.6)
  })
})
