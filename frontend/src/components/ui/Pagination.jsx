import { formatCount } from '../../utils/format.js'

/**
 * Pagination control matching the backend `PageResponse` shape
 * ({ page, size, totalElements, totalPages, first, last }).
 */
function Pagination({ page, totalPages, totalElements, onPageChange }) {
  const safeTotalPages = totalPages ?? 0
  const current = page ?? 0
  const isFirst = current <= 0
  const isLast = isFirst ? safeTotalPages <= 1 : current >= safeTotalPages - 1

  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination-summary">
        {formatCount(totalElements)} result{totalElements === 1 ? '' : 's'}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => onPageChange(current - 1)}
          disabled={isFirst}
        >
          Previous
        </button>
        <span className="pagination-page">
          Page {safeTotalPages === 0 ? 0 : current + 1} of {safeTotalPages}
        </span>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => onPageChange(current + 1)}
          disabled={isLast}
        >
          Next
        </button>
      </div>
    </nav>
  )
}

export default Pagination
