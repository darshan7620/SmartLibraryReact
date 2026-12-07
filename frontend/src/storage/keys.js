/**
 * Local Storage keys for the browser-only data layer.
 *
 * The data document and the auth session are deliberately separate so clearing
 * one does not destroy the other. All keys are namespaced to this origin.
 */

export const DB_KEY = 'smartlibrary.db'
export const DB_BACKUP_KEY = 'smartlibrary.db.backup'
export const AUTH_KEY = 'smartlibrary.auth'

export const SCHEMA_VERSION = 1

export const COLLECTIONS = [
  'users',
  'categories',
  'books',
  'bookCopies',
  'loans',
  'fines',
  'reservations',
  'bookRequests',
]

export const COUNTER_KEYS = {
  users: 'user',
  categories: 'category',
  books: 'book',
  bookCopies: 'bookCopy',
  loans: 'loan',
  fines: 'fine',
  reservations: 'reservation',
  bookRequests: 'bookRequest',
}
