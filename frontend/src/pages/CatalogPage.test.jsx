import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import CatalogPage from './CatalogPage.jsx'
import { renderWithProviders } from '../test/testUtils.jsx'
import * as booksApi from '../api/books.js'

vi.mock('../api/books.js', () => ({ listBooks: vi.fn() }))

const pageWith = (content) => ({
  content,
  page: 0,
  size: 12,
  totalElements: content.length,
  totalPages: 1,
  first: true,
  last: true,
})

describe('CatalogPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders book results from the API', async () => {
    booksApi.listBooks.mockResolvedValue(
      pageWith([
        {
          id: 1,
          title: 'Dune',
          author: 'Frank Herbert',
          isbn: '9780441013593',
          publicationYear: 1965,
          categoryName: 'Science Fiction',
        },
      ]),
    )

    renderWithProviders(<CatalogPage />, { route: '/catalog' })

    expect(await screen.findByText('Dune')).toBeInTheDocument()
    expect(screen.getByText('Frank Herbert')).toBeInTheDocument()
    expect(booksApi.listBooks).toHaveBeenCalledWith(
      expect.objectContaining({ title: undefined, page: 0 }),
    )
  })

  it('shows an empty state when no books match', async () => {
    booksApi.listBooks.mockResolvedValue(pageWith([]))
    renderWithProviders(<CatalogPage />, { route: '/catalog' })
    expect(await screen.findByText('No books found')).toBeInTheDocument()
  })

  it('shows the API error message when the request fails', async () => {
    booksApi.listBooks.mockRejectedValue({
      response: { status: 500, data: { message: 'Server down' } },
    })
    renderWithProviders(<CatalogPage />, { route: '/catalog' })
    expect(await screen.findByText('Server down')).toBeInTheDocument()
  })

  it('sends the search term to the backend', async () => {
    booksApi.listBooks.mockResolvedValue(pageWith([]))
    renderWithProviders(<CatalogPage />, { route: '/catalog' })

    fireEvent.change(screen.getByLabelText('Search term'), { target: { value: 'dune' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))

    await screen.findByText('No books found')
    expect(booksApi.listBooks).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'dune' }),
    )
  })
})
