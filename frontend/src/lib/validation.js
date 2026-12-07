import { ValidationError } from './errors.js'
import { isDateOnlyString, isDateTimeString } from './clock.js'

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Small, dependency-free validator used by the repositories.
 *
 * It collects every problem instead of throwing on the first one, so services
 * can later return the same `validationErrors` array shape the backend produced.
 */
export class Validator {
  constructor(record, entity = 'record') {
    this.record = record ?? {}
    this.entity = entity
    this.errors = []
  }

  addError(field, message) {
    this.errors.push({ field, message })
    return this
  }

  hasValue(field) {
    const value = this.record[field]
    return value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '')
  }

  requiredString(field, { min = 1, max, pattern } = {}) {
    const value = this.record[field]
    if (typeof value !== 'string' || value.trim() === '') {
      return this.addError(field, `${field} is required`)
    }
    const length = value.length
    if (min > 0 && length < min) {
      return this.addError(field, `${field} must be at least ${min} characters`)
    }
    if (max != null && length > max) {
      return this.addError(field, `${field} must be at most ${max} characters`)
    }
    if (pattern && !pattern.test(value)) {
      return this.addError(field, `${field} is not valid`)
    }
    return this
  }

  optionalString(field, { max } = {}) {
    const value = this.record[field]
    if (value === undefined || value === null || value === '') {
      return this
    }
    if (typeof value !== 'string') {
      return this.addError(field, `${field} must be a string`)
    }
    if (max != null && value.length > max) {
      return this.addError(field, `${field} must be at most ${max} characters`)
    }
    return this
  }

  requiredEmail(field, { max = 180 } = {}) {
    this.requiredString(field, { max })
    const value = this.record[field]
    if (typeof value === 'string' && value.trim() !== '' && !EMAIL_PATTERN.test(value.trim())) {
      this.addError(field, `${field} must be a valid email address`)
    }
    return this
  }

  requiredEnum(field, values) {
    const value = this.record[field]
    if (value === undefined || value === null || !values.includes(value)) {
      return this.addError(field, `${field} must be one of: ${values.join(', ')}`)
    }
    return this
  }

  requiredId(field) {
    const value = this.record[field]
    if (!Number.isInteger(value) || value <= 0) {
      return this.addError(field, `${field} must be a positive integer`)
    }
    return this
  }

  optionalId(field) {
    const value = this.record[field]
    if (value === undefined || value === null) {
      return this
    }
    if (!Number.isInteger(value) || value <= 0) {
      return this.addError(field, `${field} must be a positive integer`)
    }
    return this
  }

  requiredInteger(field, { min, max } = {}) {
    const value = this.record[field]
    if (!Number.isInteger(value)) {
      return this.addError(field, `${field} must be an integer`)
    }
    if (min != null && value < min) {
      return this.addError(field, `${field} must be at least ${min}`)
    }
    if (max != null && value > max) {
      return this.addError(field, `${field} must be at most ${max}`)
    }
    return this
  }

  optionalInteger(field, { min, max } = {}) {
    const value = this.record[field]
    if (value === undefined || value === null || value === '') {
      return this
    }
    return this.requiredInteger(field, { min, max })
  }

  requiredNumber(field, { min, max } = {}) {
    const value = this.record[field]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return this.addError(field, `${field} must be a number`)
    }
    if (min != null && value < min) {
      return this.addError(field, `${field} must be at least ${min}`)
    }
    if (max != null && value > max) {
      return this.addError(field, `${field} must be at most ${max}`)
    }
    return this
  }

  requiredBoolean(field) {
    if (typeof this.record[field] !== 'boolean') {
      this.addError(field, `${field} must be true or false`)
    }
    return this
  }

  requiredDateOnly(field) {
    if (!isDateOnlyString(this.record[field])) {
      return this.addError(field, `${field} must be a date in YYYY-MM-DD format`)
    }
    return this
  }

  optionalDateOnly(field) {
    const value = this.record[field]
    if (value === undefined || value === null) {
      return this
    }
    return this.requiredDateOnly(field)
  }

  requiredDateTime(field) {
    if (!isDateTimeString(this.record[field])) {
      return this.addError(field, `${field} must be an ISO date-time`)
    }
    return this
  }

  optionalDateTime(field) {
    const value = this.record[field]
    if (value === undefined || value === null) {
      return this
    }
    return this.requiredDateTime(field)
  }

  custom(check) {
    const message = check(this.record)
    if (message) {
      this.addError(null, message)
    }
    return this
  }

  throwIfInvalid() {
    if (this.errors.length > 0) {
      const first = this.errors[0]
      throw new ValidationError(`Invalid ${this.entity}`, {
        field: first.field,
        validationErrors: this.errors,
      })
    }
  }
}

export function validate(record, entity, build) {
  const validator = new Validator(record, entity)
  build(validator)
  validator.throwIfInvalid()
  return record
}
