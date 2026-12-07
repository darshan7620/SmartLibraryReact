/**
 * Browser-side equivalents of the backend's typed exceptions.
 *
 * Phase 3 only needs errors that the storage and repository layers can throw.
 * Phase 4 services will reuse these classes and can convert them into the
 * Axios-compatible envelope with `toApiError` so the existing pages keep using
 * `getErrorMessage`/`getFieldErrors` unchanged.
 *
 * The classes deliberately carry the same HTTP status codes the old REST API
 * used, so the eventual adapter layer does not have to guess.
 */

const STATUS_TEXT = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
}

export class LibraryError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = new.target.name
    this.status = options.status ?? 400
    this.code = options.code ?? 'LIBRARY_ERROR'
    this.field = options.field ?? null
    this.validationErrors = options.validationErrors ?? null
    if (options.cause) {
      this.cause = options.cause
    }
  }
}

export class ValidationError extends LibraryError {
  constructor(message = 'Validation failed', options = {}) {
    super(message, {
      status: 400,
      code: 'VALIDATION_ERROR',
      ...options,
    })
    if (!this.validationErrors) {
      this.validationErrors = this.field
        ? [{ field: this.field, message }]
        : [{ field: null, message }]
    }
  }
}

export class UnauthorizedError extends LibraryError {
  constructor(message = 'Invalid email or password', options = {}) {
    super(message, { status: 401, code: 'UNAUTHORIZED', ...options })
  }
}

export class ForbiddenError extends LibraryError {
  constructor(message = 'You do not have permission to perform this action', options = {}) {
    super(message, { status: 403, code: 'FORBIDDEN', ...options })
  }
}

export class NotFoundError extends LibraryError {
  constructor(message = 'Resource not found', options = {}) {
    super(message, { status: 404, code: 'NOT_FOUND', ...options })
  }
}

export class DuplicateResourceError extends LibraryError {
  constructor(message = 'Resource already exists', options = {}) {
    super(message, { status: 409, code: 'DUPLICATE_RESOURCE', ...options })
  }
}

export class ResourceInUseError extends LibraryError {
  constructor(message = 'Resource is in use', options = {}) {
    super(message, { status: 409, code: 'RESOURCE_IN_USE', ...options })
  }
}

export class InvalidReferenceError extends LibraryError {
  constructor(message = 'Referenced resource does not exist', options = {}) {
    super(message, { status: 400, code: 'INVALID_REFERENCE', ...options })
  }
}

export class ConflictError extends LibraryError {
  constructor(message = 'The request conflicts with the current state', options = {}) {
    super(message, { status: 409, code: 'CONFLICT', ...options })
  }
}

export class StorageError extends LibraryError {
  constructor(message = 'Local storage operation failed', options = {}) {
    super(message, { status: 500, code: 'STORAGE_ERROR', ...options })
  }
}

export class StorageUnavailableError extends StorageError {
  constructor(message = 'Local storage is not available in this browser', options = {}) {
    super(message, { code: 'STORAGE_UNAVAILABLE', ...options })
  }
}

export class StorageQuotaError extends StorageError {
  constructor(message = 'Local storage is full; the data could not be saved', options = {}) {
    super(message, { code: 'STORAGE_QUOTA_EXCEEDED', ...options })
  }
}

export class StorageCorruptionError extends StorageError {
  constructor(message = 'The stored library data is corrupt and could not be recovered', options = {}) {
    super(message, { code: 'STORAGE_CORRUPT', ...options })
  }
}

export class UnsupportedSchemaVersionError extends StorageError {
  constructor(message = 'The stored library data uses an unsupported schema version', options = {}) {
    super(message, { code: 'UNSUPPORTED_SCHEMA_VERSION', ...options })
  }
}

export function isLibraryError(error) {
  return error instanceof LibraryError
}

export function statusText(status) {
  return STATUS_TEXT[status] ?? 'Error'
}

/**
 * Build the response body shape the old backend produced. Kept here so Phase 4
 * can attach it to thrown errors without importing a server-only module.
 */
export function toApiErrorBody(error, path = null) {
  const status = error?.status ?? 500
  const message = error?.message || 'Something went wrong.'
  return {
    timestamp: new Date().toISOString(),
    status,
    error: statusText(status),
    message,
    path,
    validationErrors: error?.validationErrors ?? null,
  }
}

/**
 * Convert an error into the Axios-like shape `frontend/src/utils/errors.js`
 * already understands. This is additive: it does not replace the raw error, so
 * callers that inspect `error.status` keep working.
 */
export function toApiError(error, path = null) {
  if (!error || typeof error !== 'object') {
    return error
  }
  if (!error.response) {
    error.response = {
      status: error.status ?? 500,
      data: toApiErrorBody(error, path),
    }
  }
  return error
}
