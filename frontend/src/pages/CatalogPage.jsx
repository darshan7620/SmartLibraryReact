import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listBooks } from '../api/books.js'
import { useApiResource } from '../hooks/useApiResource.js'
import AsyncSection from '../components/ui/AsyncSection.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Pagination from '../components/ui/Pagination.jsx'

const PAGE_SIZE = 12

const searchFields = [
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'isbn', label: 'ISBN' },
]

function CatalogPage() {
  const [params, setParams] = useSearchParams()
  const fieldParam = params.get('field')
  const field = searchFields.some((item) => item.value === fieldParam) ? fieldParam : 'title'
  const term = params.get('q') ?? ''
  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0)

  const [input, setInput] = useState(term)
  useEffect(() => {
    setInput(term)
  }, [term])

  const { data, loading, error, reload } = useApiResource(
    () =>
      listBooks({
        [field]: term || undefined,
        page,
        size: PAGE_SIZE,
        sort: 'title,asc',
      }),
    [field, term, page],
  )

  function applySearch(event) {
    event.preventDefault()
    const next = new URLSearchParams()
    if (input.trim()) next.set('q', input.trim())
    if (field !== 'title') next.set('field', field)
    setParams(next)
  }

  function changeField(event) {
    const next = new URLSearchParams(params)
    next.set('field', event.target.value)
    next.delete('page')
    setParams(next)
  }

  function goToPage(nextPage) {
    const next = new URLSearchParams(params)
    next.set('page', String(nextPage))
    setParams(next)
  }

  const books = data?.content ?? []

  return (
    <section className="section">
      <div className="container">
        <header className="page-header">
          <div>
            <p className="page-eyebrow">Catalogue</p>
            <h1 className="page-title">Browse the collection</h1>
            <p className="page-subtitle">
              Search by title, author, or ISBN to find your next read.
            </p>
          </div>
        </header>

        <form className="catalog-search" role="search" onSubmit={applySearch}>
          <label className="sr-only" htmlFor="catalog-field">
            Search field
          </label>
          <select
            id="catalog-field"
            className="input catalog-field"
            value={field}
            onChange={changeField}
          >
            {searchFields.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <input
            type="search"
            className="input catalog-term"
            aria-label="Search term"
            placeholder={`Search by ${field}`}
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>

        <AsyncSection loading={loading} error={error} onRetry={reload} loadingLabel="Loading catalogue…">
          {books.length === 0 ? (
            <EmptyState
              title="No books found"
              message={
                term
                  ? `No books matched "${term}" by ${field}. Try a different search.`
                  : 'The catalogue is empty right now.'
              }
            />
          ) : (
            <>
              <ul className="book-grid">
                {books.map((book) => (
                  <li key={book.id}>
                    <Link to={`/catalog/${book.id}`} className="book-card">
                      <span className="book-card-cover" aria-hidden="true">
                        <span className="book-card-spine" />
                      </span>
                      <span className="book-card-body">
                        {book.categoryName ? (
                          <span className="book-card-category">{book.categoryName}</span>
                        ) : null}
                        <span className="book-card-title">{book.title}</span>
                        <span className="book-card-author">{book.author}</span>
                        <span className="book-card-meta">
                          {book.publicationYear ? `${book.publicationYear} · ` : ''}
                          ISBN {book.isbn}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={goToPage}
              />
            </>
          )}
        </AsyncSection>
      </div>
    </section>
  )
}

export default CatalogPage
