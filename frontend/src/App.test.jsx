import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App.jsx'
import { initializeDb } from './storage/db.js'

vi.mock('./storage/db.js', () => ({
  initializeDb: vi.fn(),
}))

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  )
}

describe('App bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the loading state and renders the app after storage initialization', async () => {
    initializeDb.mockResolvedValue({})
    renderApp()

    expect(screen.getByText('Preparing your library…')).toBeInTheDocument()
    expect(
      await screen.findByText('Ready to modernize your library?'),
    ).toBeInTheDocument()
    expect(initializeDb).toHaveBeenCalledTimes(1)
  })

  it('shows a controlled error when storage initialization fails', async () => {
    initializeDb.mockRejectedValue(new Error('Stored data is corrupt'))
    renderApp()

    expect(await screen.findByText(/The library data could not be opened/)).toBeInTheDocument()
    expect(screen.getByText(/Stored data is corrupt/)).toBeInTheDocument()
  })
})
