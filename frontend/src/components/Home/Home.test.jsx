import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../../auth/context'
import Home from './Home'

// Renders Home for the given user (null means logged out)
function renderHome(user) {
  render(
    <AuthContext.Provider value={{ user, setUser: vi.fn() }}>
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

// Tests for the home page
describe('Home', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the logo with log in and create account links when logged out', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderHome(null)

    expect(screen.getByAltText(/forklore logo/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: /create account/i })).toHaveAttribute('href', '/signup')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the discovery page with the header to a logged-in user', () => {
    renderHome({ id: 7, username: 'alice' })

    expect(screen.getByRole('heading', { name: /discover stories/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'My stories' })).toHaveAttribute('href', '/my-stories')
    expect(screen.queryByRole('link', { name: /log in/i })).not.toBeInTheDocument()
  })
})
