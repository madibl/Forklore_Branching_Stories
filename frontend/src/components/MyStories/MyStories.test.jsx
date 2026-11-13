import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../../auth/context'
import MyStories from './MyStories'

const alice = { id: 7, username: 'alice' }

// Renders the My stories page for the given user
function renderMyStories(user) {
  render(
    <AuthContext.Provider value={{ user, setUser: vi.fn() }}>
      <MemoryRouter initialEntries={['/my-stories']}>
        <Routes>
          <Route path="/my-stories" element={<MyStories />} />
          <Route path="/" element={<p>home page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

// Stubs fetch so the story list returns stories and story creation returns created
function stubFetch({ stories = [], created } = {}) {
  const fetchMock = vi.fn((url, options = {}) =>
    Promise.resolve({
      ok: true,
      json: async () => (options.method === 'POST' ? created : stories),
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Tests for the my stories page
describe('MyStories', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends a logged-out visitor to the home page', () => {
    const fetchMock = stubFetch()
    renderMyStories(null)

    expect(screen.getByText('home page')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lists the stories the user owns or edits', async () => {
    stubFetch({ stories: [{ id: 1, title: 'Lighthouse', role: 'owner', status: 'PUBLISHED', visibility: 'PUBLIC' }] })
    renderMyStories(alice)

    expect(screen.getByRole('heading', { name: 'My stories' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /lighthouse/i })).toHaveAttribute('href', '/stories/1')
    expect(screen.getByRole('button', { name: '+ Create Story' })).toBeInTheDocument()
  })

  it('has a header with the user menu and links to discovery and my stories', async () => {
    stubFetch()
    renderMyStories(alice)

    expect(screen.getByRole('button', { name: /open account menu/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'My stories' })).toHaveAttribute('href', '/my-stories')
    expect(screen.getByRole('link', { name: /forklore discovery/i })).toHaveAttribute('href', '/')
    expect(await screen.findByText(/no stories yet/i)).toBeInTheDocument()
  })

  it('tells a user with no stories how to start', async () => {
    stubFetch({ stories: [] })
    renderMyStories(alice)

    expect(await screen.findByText(/no stories yet/i)).toBeInTheDocument()
  })

  it('opens the form from the button and shows the new story afterwards', async () => {
    stubFetch({
      created: { id: 9, title: 'Fresh tale', role: 'owner', status: 'DRAFT', visibility: 'PRIVATE' },
    })
    renderMyStories(alice)

    fireEvent.click(screen.getByRole('button', { name: '+ Create Story' }))
    fireEvent.change(await screen.findByLabelText(/title/i), { target: { value: 'Fresh tale' } })
    fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

    expect(await screen.findByText('Fresh tale')).toBeInTheDocument()
  })

  it('shows the tags of each story on its card', async () => {
    stubFetch({
      stories: [{
        id: 1, title: 'Lighthouse', role: 'owner', status: 'PUBLISHED', visibility: 'PUBLIC',
        tags: ['horror', 'mystery'],
      }],
    })
    renderMyStories(alice)

    expect(await screen.findByText('horror')).toBeInTheDocument()
    expect(screen.getByText('mystery')).toBeInTheDocument()
  })
})
