import { describe, it, expect } from 'vitest'
import { getErrorMessage, getFieldErrors, getErrorStatus } from './errors.js'

describe('error helpers', () => {
  it('reads the backend error message and status', () => {
    const error = { response: { status: 409, data: { message: 'Duplicate resource' } } }
    expect(getErrorMessage(error)).toBe('Duplicate resource')
    expect(getErrorStatus(error)).toBe(409)
  })

  it('maps validationErrors into a field map', () => {
    const error = {
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          validationErrors: [
            { field: 'email', message: 'must be a well-formed email address' },
            { field: 'password', message: 'size must be between 8 and 100' },
          ],
        },
      },
    }
    expect(getFieldErrors(error)).toEqual({
      email: 'must be a well-formed email address',
      password: 'size must be between 8 and 100',
    })
  })

  it('returns an empty object when there are no validation errors', () => {
    expect(getFieldErrors({ response: { data: {} } })).toEqual({})
  })

  it('uses a network-specific message', () => {
    expect(getErrorMessage({ code: 'ERR_NETWORK' })).toMatch(/Cannot reach the server/)
  })

  it('uses a session message for 401', () => {
    expect(getErrorMessage({ response: { status: 401 } })).toMatch(/session has expired/)
  })
})
