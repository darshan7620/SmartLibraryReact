/**
 * Normalise errors into a predictable shape for the UI.
 * API adapters throw Axios-compatible error objects, so the same shape is handled here.
 */
export function getErrorStatus(error) {
  return error?.response?.status ?? null
}

export function getErrorMessage(error) {
  if (!error) return 'Something went wrong.'
  const data = error.response?.data
  if (data && typeof data === 'object' && typeof data.message === 'string' && data.message) {
    return data.message
  }
  if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
    return 'Cannot reach the server. Make sure the backend is running and the API URL is correct.'
  }
  if (error.response?.status === 401) return 'Your session has expired. Please sign in again.'
  if (error.response?.status === 403) return 'You do not have permission to perform this action.'
  if (error.response?.status >= 500) return 'The server encountered an error. Please try again.'
  return error.message || 'Something went wrong.'
}

/** Map the backend's `validationErrors` array into a { field: message } object. */
export function getFieldErrors(error) {
  const items = error?.response?.data?.validationErrors
  if (!Array.isArray(items)) return {}
  return items.reduce((acc, item) => {
    if (item && item.field) acc[item.field] = item.message
    return acc
  }, {})
}

export function isUnauthorized(error) {
  return getErrorStatus(error) === 401
}

export function isForbidden(error) {
  return getErrorStatus(error) === 403
}
