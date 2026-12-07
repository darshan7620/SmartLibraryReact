/**
 * Money helpers matching the backend's `BigDecimal` behaviour for the demo
 * fine policy. Fines are the only monetary values in the application.
 */

const DEFAULT_SCALE = 2

/**
 * Round half away from zero to `scale` decimal places, the same result as
 * `BigDecimal.setScale(scale, RoundingMode.HALF_UP)` for the positive amounts
 * this application uses.
 */
export function roundHalfUp(value, scale = DEFAULT_SCALE) {
  const number = Number(value)
  if (!Number.isFinite(number)) {
    return NaN
  }
  const factor = 10 ** scale
  const sign = number < 0 ? -1 : 1
  const scaled = Math.abs(number) * factor
  // Nudge by one scaled ULP so values such as 1.005 (stored as
  // 100.49999999999999) round the same way BigDecimal HALF_UP does.
  const rounded = Math.round(scaled + Number.EPSILON * scaled)
  return (sign * rounded) / factor
}

/** Round a monetary value to two decimals. */
export function roundMoney(value) {
  return roundHalfUp(value, DEFAULT_SCALE)
}

/**
 * The demo fine policy: number of overdue whole days multiplied by the
 * configured daily rate, rounded to two decimals.
 */
export function calculateFine(overdueDays, dailyRate = 0.5) {
  const days = Number(overdueDays)
  const rate = Number(dailyRate)
  if (!Number.isFinite(days) || !Number.isFinite(rate) || days <= 0) {
    return 0
  }
  return roundMoney(days * rate)
}

/** Sum monetary values without accumulating binary floating-point noise. */
export function sumMoney(values, scale = DEFAULT_SCALE) {
  const total = values.reduce((sum, value) => sum + Number(value || 0), 0)
  return roundHalfUp(total, scale)
}
