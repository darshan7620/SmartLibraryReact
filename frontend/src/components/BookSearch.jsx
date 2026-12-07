import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function BookSearch({ placeholder = 'Search books by title, author, or ISBN' }) {
  const [term, setTerm] = useState('')
  const navigate = useNavigate()

  function handleSubmit(event) {
    event.preventDefault()
    const query = term.trim()
    navigate(query ? `/catalog?q=${encodeURIComponent(query)}` : '/catalog')
  }

  return (
    <form className="book-search" role="search" onSubmit={handleSubmit}>
      <input
        type="search"
        className="book-search-input"
        placeholder={placeholder}
        aria-label="Search books"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
      />
      <button type="submit" className="btn btn-primary">
        Search
      </button>
    </form>
  )
}

export default BookSearch
