import { usersRepository } from './users.js'
import { categoriesRepository } from './categories.js'
import { booksRepository } from './books.js'
import { bookCopiesRepository } from './bookCopies.js'
import { loansRepository } from './loans.js'
import { finesRepository } from './fines.js'
import { reservationsRepository } from './reservations.js'
import { bookRequestsRepository } from './bookRequests.js'

export {
  usersRepository,
  categoriesRepository,
  booksRepository,
  bookCopiesRepository,
  loansRepository,
  finesRepository,
  reservationsRepository,
  bookRequestsRepository,
}

export const repositories = {
  users: usersRepository,
  categories: categoriesRepository,
  books: booksRepository,
  bookCopies: bookCopiesRepository,
  loans: loansRepository,
  fines: finesRepository,
  reservations: reservationsRepository,
  bookRequests: bookRequestsRepository,
}
