import {
  BOOK_REQUESTS,
  BOOKS,
  CATEGORIES,
  DEMO_PASSWORD,
  LOANS,
  RESERVATIONS,
  SPECIAL_COPIES,
  USERS,
} from './demoData.js'
import { SCHEMA_VERSION, COLLECTIONS, COUNTER_KEYS } from './keys.js'
import {
  addDays,
  addHours,
  atLocalTime,
  daysBetweenDateOnly,
  parseDateOnly,
  toDateOnly,
  toLocalDateTime,
} from '../lib/clock.js'
import { calculateFine } from '../lib/money.js'
import { hashPassword } from '../lib/password.js'

const LOAN_DURATION_DAYS = 14
const FINE_DAILY_RATE = 0.5
const DECIDER_EMAIL = 'demo.librarian1@example.com'

/** Deterministic copy count for a 1-based catalogue sequence number. */
export function copiesForBook(bookNumber) {
  return 2 + ((bookNumber - 1) % 4)
}

/** Deterministic copy code: `COPY-<book>-<copy>` with zero padding. */
export function copyCode(bookNumber, copyNumber) {
  return `COPY-${String(bookNumber).padStart(3, '0')}-${String(copyNumber).padStart(2, '0')}`
}

/** Unique, checksum-valid ISBN-13 for a 1-based catalogue sequence number. */
export function isbn13(sequence) {
  const base = `97814${String(sequence).padStart(7, '0')}`
  let sum = 0
  for (let index = 0; index < base.length; index += 1) {
    const digit = base.charCodeAt(index) - 48
    sum += index % 2 === 0 ? digit : digit * 3
  }
  const checkDigit = (10 - (sum % 10)) % 10
  return `${base}${checkDigit}`
}

function plusDays(dateOnly, days) {
  const date = parseDateOnly(dateOnly)
  return toDateOnly(addDays(date, days))
}

function loanDates(kind, index, today) {
  switch (kind) {
    case 'ACTIVE': {
      const issueDate = plusDays(today, -(3 + (index % 5)))
      return {
        issueDate,
        dueDate: plusDays(issueDate, LOAN_DURATION_DAYS),
        returnDate: null,
        status: 'ACTIVE',
      }
    }
    case 'ACTIVE_OVERDUE': {
      const issueDate = plusDays(today, -(20 + (index % 10)))
      return {
        issueDate,
        dueDate: plusDays(issueDate, LOAN_DURATION_DAYS),
        returnDate: null,
        status: 'ACTIVE',
      }
    }
    case 'RETURNED_ON_TIME': {
      const issueDate = plusDays(today, -(30 + (index % 10)))
      const dueDate = plusDays(issueDate, LOAN_DURATION_DAYS)
      return {
        issueDate,
        dueDate,
        returnDate: plusDays(dueDate, -(1 + (index % 4))),
        status: 'RETURNED',
      }
    }
    case 'RETURNED_LATE': {
      const issueDate = plusDays(today, -(45 + (index % 10)))
      const dueDate = plusDays(issueDate, LOAN_DURATION_DAYS)
      return {
        issueDate,
        dueDate,
        returnDate: plusDays(dueDate, 2 + (index % 10)),
        status: 'RETURNED',
      }
    }
    default:
      throw new Error(`Unknown loan kind ${kind}`)
  }
}

function reservationDates(kind, now) {
  switch (kind) {
    case 'WAITING':
      return {
        reservationDate: toLocalDateTime(addHours(now, -8)),
        status: 'WAITING',
        expiresAt: toLocalDateTime(addHours(now, 40)),
      }
    case 'READY_FOR_PICKUP':
      return {
        reservationDate: toLocalDateTime(addHours(now, -20)),
        status: 'READY_FOR_PICKUP',
        expiresAt: toLocalDateTime(addHours(now, 28)),
      }
    case 'WAITING_EXPIRED':
      return {
        reservationDate: toLocalDateTime(addDays(now, -5)),
        status: 'WAITING',
        expiresAt: toLocalDateTime(addDays(now, -3)),
      }
    case 'FULFILLED':
      return {
        reservationDate: toLocalDateTime(addDays(now, -12)),
        status: 'FULFILLED',
        expiresAt: toLocalDateTime(addDays(now, -10)),
      }
    case 'CANCELLED':
      return {
        reservationDate: toLocalDateTime(addDays(now, -9)),
        status: 'CANCELLED',
        expiresAt: toLocalDateTime(addDays(now, -7)),
      }
    default:
      throw new Error(`Unknown reservation kind ${kind}`)
  }
}

function emptyCounters() {
  return Object.fromEntries(COLLECTIONS.map((collection) => [COUNTER_KEYS[collection], 0]))
}

function groupByFirstOccurrence(rows, keyFn) {
  const groups = new Map()
  for (const row of rows) {
    const key = keyFn(row)
    if (!groups.has(key)) {
      groups.set(key, [])
    }
    groups.get(key).push(row)
  }
  return groups
}

/**
 * Build the complete demo document, mirroring `DemoDataSeeder` step by step.
 *
 * Ordering matters for IDs: users, categories, books, and copies follow the
 * catalogue order; loans and requests follow their catalogue order; reservations
 * are grouped by book in first-appearance order, exactly as the Java seeder's
 * `LinkedHashMap` does. The resulting IDs therefore match a fresh backend seed.
 *
 * @param {object} [options]
 * @param {Date} [options.now] seed clock; defaults to the current time
 * @param {number} [options.iterations] PBKDF2 iterations; defaults to the strong production value
 */
export async function buildSeedDocument({ now = new Date(), iterations } = {}) {
  const counters = emptyCounters()

  const categories = CATEGORIES.map((seed, index) => ({
    id: index + 1,
    name: seed.name,
    description: seed.description,
    createdAt: toLocalDateTime(now),
    version: 0,
  }))
  counters.category = categories.length

  const categoryIdByName = new Map(categories.map((category) => [category.name, category.id]))

  const users = []
  for (let index = 0; index < USERS.length; index += 1) {
    const seed = USERS[index]
    const password = await hashPassword(DEMO_PASSWORD, iterations ? { iterations } : undefined)
    users.push({
      id: index + 1,
      fullName: seed.fullName,
      email: seed.email,
      phoneNumber: seed.phoneNumber,
      role: seed.role,
      active: true,
      createdAt: toLocalDateTime(now),
      version: 0,
      passwordHash: password.passwordHash,
      passwordSalt: password.passwordSalt,
      passwordIterations: password.passwordIterations,
    })
  }
  counters.user = users.length

  const books = BOOKS.map((seed, index) => {
    const categoryId = categoryIdByName.get(seed.categoryName)
    if (categoryId === undefined) {
      throw new Error(`Demo data references unknown category ${seed.categoryName}`)
    }
    return {
      id: index + 1,
      isbn: isbn13(index + 1),
      title: seed.title,
      author: seed.author,
      publisher: seed.publisher,
      publicationYear: seed.publicationYear,
      description: seed.description,
      categoryId,
      categoryName: seed.categoryName,
      createdAt: toLocalDateTime(now),
      updatedAt: toLocalDateTime(now),
      version: 0,
    }
  })
  counters.book = books.length

  const specialStatuses = new Map(
    SPECIAL_COPIES.map((seed) => [`${seed.bookNumber}:${seed.copyNumber}`, seed.status]),
  )

  const bookCopies = []
  const copiesByBookNumber = new Map()
  for (let bookNumber = 1; bookNumber <= books.length; bookNumber += 1) {
    const book = books[bookNumber - 1]
    const perBook = []
    const copyCount = copiesForBook(bookNumber)
    for (let copyNumber = 1; copyNumber <= copyCount; copyNumber += 1) {
      const special = specialStatuses.get(`${bookNumber}:${copyNumber}`)
      const copy = {
        id: bookCopies.length + 1,
        copyCode: copyCode(bookNumber, copyNumber),
        bookId: book.id,
        bookTitle: book.title,
        status: special ?? 'AVAILABLE',
        acquiredAt: toLocalDateTime(addDays(now, -(60 + bookNumber * 3))),
        version: 0,
      }
      bookCopies.push(copy)
      perBook.push(copy)
    }
    copiesByBookNumber.set(bookNumber, perBook)
  }
  counters.bookCopy = bookCopies.length

  const today = toDateOnly(now)
  const loans = []
  const fines = []
  const loanIdsByUserAndBook = new Map()
  for (let index = 1; index <= LOANS.length; index += 1) {
    const seed = LOANS[index - 1]
    const user = users.find((candidate) => candidate.email === seed.memberEmail)
    if (!user) {
      throw new Error(`Demo data references unknown user ${seed.memberEmail}`)
    }
    const perBook = copiesByBookNumber.get(seed.bookNumber)
    const copyIndex = Math.min(Math.max(seed.copyNumber, 1), perBook.length) - 1
    const copy = perBook[copyIndex]
    if (copy.status !== 'AVAILABLE') {
      // Matches the Java seeder: a copy that already has a special status does
      // not receive a demo loan. The catalogue is balanced so this never fires.
      continue
    }

    const dates = loanDates(seed.kind, index, today)
    const loan = {
      id: loans.length + 1,
      userId: user.id,
      userFullName: user.fullName,
      bookCopyId: copy.id,
      copyCode: copy.copyCode,
      bookId: copy.bookId,
      bookTitle: copy.bookTitle,
      issueDate: dates.issueDate,
      dueDate: dates.dueDate,
      returnDate: dates.returnDate,
      status: dates.status,
      createdAt: toLocalDateTime(now),
      version: 0,
    }
    loans.push(loan)
    loanIdsByUserAndBook.set(`${user.id}:${copy.bookId}`, loan.id)

    if (dates.status === 'ACTIVE') {
      copy.status = 'LOANED'
    }

    if (seed.kind === 'RETURNED_LATE' && seed.fineStatus) {
      const overdueDays = Math.max(
        daysBetweenDateOnly(dates.dueDate, dates.returnDate),
        0,
      )
      if (overdueDays > 0) {
        const assessedAt = atLocalTime(dates.returnDate, 10, 0, 0)
        const fine = {
          id: fines.length + 1,
          loanId: loan.id,
          userId: user.id,
          userFullName: user.fullName,
          amount: calculateFine(overdueDays, FINE_DAILY_RATE),
          status: seed.fineStatus,
          assessedAt: toLocalDateTime(assessedAt),
          paidAt:
            seed.fineStatus === 'PAID'
              ? toLocalDateTime(addDays(assessedAt, 3))
              : null,
          version: 0,
        }
        fines.push(fine)
      }
    }
  }
  counters.loan = loans.length
  counters.fine = fines.length

  const reservations = []
  const reservationGroups = groupByFirstOccurrence(RESERVATIONS, (seed) => seed.bookNumber)
  for (const [bookNumber, seeds] of reservationGroups) {
    const book = books[bookNumber - 1]
    if (!book) {
      throw new Error(`Demo data references unknown book ${bookNumber}`)
    }
    let nextPosition = 1 // no existing reservations during a fresh seed
    for (const seed of seeds) {
      const user = users.find((candidate) => candidate.email === seed.memberEmail)
      if (!user) {
        throw new Error(`Demo data references unknown user ${seed.memberEmail}`)
      }
      const dates = reservationDates(seed.kind, now)
      reservations.push({
        id: reservations.length + 1,
        userId: user.id,
        userFullName: user.fullName,
        bookId: book.id,
        bookTitle: book.title,
        reservationDate: dates.reservationDate,
        status: dates.status,
        queuePosition: nextPosition,
        expiresAt: dates.expiresAt,
        version: 0,
      })
      nextPosition += 1
    }
  }
  counters.reservation = reservations.length

  const decider = users.find((user) => user.email === DECIDER_EMAIL)
  if (!decider) {
    throw new Error(`Demo data references unknown librarian ${DECIDER_EMAIL}`)
  }

  const bookRequests = []
  for (let index = 1; index <= BOOK_REQUESTS.length; index += 1) {
    const seed = BOOK_REQUESTS[index - 1]
    const user = users.find((candidate) => candidate.email === seed.memberEmail)
    if (!user) {
      throw new Error(`Demo data references unknown user ${seed.memberEmail}`)
    }
    const book = books[seed.bookNumber - 1]
    if (!book) {
      throw new Error(`Demo data references unknown book ${seed.bookNumber}`)
    }
    const requestedAt = addDays(now, -(2 + index))
    const request = {
      id: bookRequests.length + 1,
      userId: user.id,
      userFullName: user.fullName,
      bookId: book.id,
      bookTitle: book.title,
      bookIsbn: book.isbn,
      status: seed.kind,
      requestedAt: toLocalDateTime(requestedAt),
      decidedAt: null,
      decidedById: null,
      decidedByName: null,
      decisionNote: null,
      loanId: null,
      version: 0,
    }

    if (seed.kind === 'APPROVED') {
      const loanId = loanIdsByUserAndBook.get(`${user.id}:${book.id}`)
      request.decidedAt = toLocalDateTime(addHours(requestedAt, 6))
      request.decidedById = decider.id
      request.decidedByName = decider.fullName
      request.loanId = loanId ?? null
    } else if (seed.kind === 'REJECTED') {
      request.decidedAt = toLocalDateTime(addHours(requestedAt, 6))
      request.decidedById = decider.id
      request.decidedByName = decider.fullName
      request.decisionNote = seed.decisionNote
    }

    bookRequests.push(request)
  }
  counters.bookRequest = bookRequests.length

  return {
    schemaVersion: SCHEMA_VERSION,
    seededAt: now.toISOString(),
    counters,
    users,
    categories,
    books,
    bookCopies,
    loans,
    fines,
    reservations,
    bookRequests,
  }
}
