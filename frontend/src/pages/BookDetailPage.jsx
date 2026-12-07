import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getBook } from '../api/books.js'
import { listBookCopies } from '../api/bookCopies.js'
import { createReservation } from '../api/reservations.js'
import { createBookRequest } from '../api/bookRequests.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { getErrorMessage } from '../utils/errors.js'
import { formatLabel } from '../utils/format.js'
import AsyncSection from '../components/ui/AsyncSection.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import Alert from '../components/ui/Alert.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

function BookDetailPage() {
  const { bookId } = useParams()
  const { isAuthenticated, isMember, isLibrarian } = useAuth()

  const { data: book, loading, error, reload } = useApiResource(() => getBook(bookId), [bookId])

  const { data: copiesPage } = useApiResource(
    () =>
      isAuthenticated
        ? listBookCopies({ bookId, size: 50, sort: 'copyCode,asc' })
        : Promise.resolve(null),
    [bookId, isAuthenticated],
  )

  const [reserving, setReserving] = useState(false)
  const [reserveError, setReserveError] = useState(null)
  const [reservation, setReservation] = useState(null)
  const [requesting, setRequesting] = useState(false)
  const [requestError, setRequestError] = useState(null)
  const [bookRequest, setBookRequest] = useState(null)

  async function handleReserve() {
    setReserving(true)
    setReserveError(null)
    try {
      const result = await createReservation({ bookId: Number(bookId) })
      setReservation(result)
    } catch (err) {
      setReserveError(getErrorMessage(err))
    } finally {
      setReserving(false)
    }
  }

  async function handleRequest() {
    setRequesting(true)
    setRequestError(null)
    try {
      const result = await createBookRequest({ bookId: Number(bookId) })
      setBookRequest(result)
    } catch (err) {
      setRequestError(getErrorMessage(err))
    } finally {
      setRequesting(false)
    }
  }

  const copies = copiesPage?.content ?? []
  const availableCount = copies.filter((copy) => copy.status === 'AVAILABLE').length

  return (
    <section className="section">
      <div className="container">
        <p className="breadcrumb">
          <Link to="/catalog">Catalogue</Link>
          <span aria-hidden="true"> / </span>
          <span>Book details</span>
        </p>

        <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading book…">
          {book ? (
            <div className="book-detail">
              <div className="book-detail-cover" aria-hidden="true">
                <span className="book-detail-spine" />
              </div>

              <div className="book-detail-info">
                {book.categoryName ? (
                  <span className="book-card-category">{book.categoryName}</span>
                ) : null}
                <h1 className="book-detail-title">{book.title}</h1>
                <p className="book-detail-author">by {book.author}</p>

                <dl className="book-detail-meta">
                  <div>
                    <dt>ISBN</dt>
                    <dd>{book.isbn}</dd>
                  </div>
                  <div>
                    <dt>Publisher</dt>
                    <dd>{book.publisher || '—'}</dd>
                  </div>
                  <div>
                    <dt>Published</dt>
                    <dd>{book.publicationYear || '—'}</dd>
                  </div>
                </dl>

                {book.description ? (
                  <p className="book-detail-description">{book.description}</p>
                ) : null}

                <div className="book-detail-actions">
                  {isAuthenticated ? (
                    <>
                      <span className="availability">
                        <strong>{availableCount}</strong> of {copies.length} copies available
                      </span>
                      {isMember ? (
                        <div className="book-detail-buttons">
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleRequest}
                            disabled={requesting || Boolean(bookRequest)}
                          >
                            {bookRequest
                              ? 'Requested'
                              : requesting
                                ? 'Requesting…'
                                : 'Request this book'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={handleReserve}
                            disabled={reserving || Boolean(reservation)}
                          >
                            {reservation ? 'Reserved' : reserving ? 'Reserving…' : 'Reserve this book'}
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="availability-hint">
                      <p>Sign in to view copy availability and reserve this book.</p>
                      <Link to="/login" className="btn btn-outline">
                        Sign in
                      </Link>
                    </div>
                  )}
                </div>

                {reserveError ? <Alert tone="error">{reserveError}</Alert> : null}
                {reservation ? (
                  <Alert tone="success">
                    Reserved. Your queue position is {reservation.queuePosition} and the status is{' '}
                    {formatLabel(reservation.effectiveStatus || reservation.status)}.
                  </Alert>
                ) : null}
                {requestError ? <Alert tone="error">{requestError}</Alert> : null}
                {bookRequest ? (
                  <Alert tone="success">
                    Request submitted. A librarian will review it; track it under{' '}
                    <Link to="/dashboard/requests">My Requests</Link>.
                  </Alert>
                ) : null}
              </div>
            </div>
          ) : null}

          {isAuthenticated ? (
            <div className="copies-section">
              <h2 className="subsection-title">Copies</h2>
              {copies.length === 0 ? (
                <EmptyState
                  title="No copies recorded"
                  message="This title has no physical copies in the collection yet."
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Copy code</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {copies.map((copy) => (
                        <tr key={copy.id}>
                          <td>{copy.copyCode}</td>
                          <td>
                            <StatusBadge status={copy.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {isLibrarian ? (
                <p className="muted-note">
                  Manage copies for this title in the librarian console.
                </p>
              ) : null}
            </div>
          ) : null}
        </AsyncSection>
      </div>
    </section>
  )
}

export default BookDetailPage
