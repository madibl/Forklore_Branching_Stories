import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../../auth/context'
import StoryGraphPage from './StoryGraphPage'

const alice = { id: 7, username: 'alice' }

const arrival = { id: 1, storyId: 3, title: 'Arrival', content: 'Opening text.' }
const tower = { id: 2, storyId: 3, title: 'Tower', content: 'Climbing text.' }
const climb = { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb', displayOrder: 0 }

// A chapter with two ways in: straight from the opening, or by way of the tower.
const vault = { id: 3, storyId: 3, title: 'Vault', content: 'Vault text.' }
const sneak = { id: 11, fromNodeId: 1, toNodeId: 3, label: 'Sneak in', displayOrder: 1 }
const descend = { id: 12, fromNodeId: 2, toNodeId: 3, label: 'Go down', displayOrder: 5 }

/** Shows the current URL so tests can check which chapter is open. */
function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderPage({ user = alice, path = '/stories/3' } = {}) {
  render(
    <AuthContext.Provider value={{ user, setUser: vi.fn() }}>
      <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.split('?')[1] ? `?${path.split('?')[1]}` : '', state: { title: 'Nice Story' } }]}>
        <Routes>
          <Route path="/stories/:storyId" element={<><StoryGraphPage /><LocationProbe /></>} />
          <Route path="/" element={<><p>Home</p><LocationProbe /></>} />
          <Route path="/my-stories" element={<><p>Story list</p><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function stubFetch({
  story = { id: 3, title: 'Nice Story', startNodeId: 1 },
  nodes = [],
  edges = [],
  created,
  connected,
  failure,
  saveStatus = 200,
  edgeSaveStatus = 200,
  ok = true,
  status = 200,
} = {}) {
  const fetchMock = vi.fn((url, options = {}) => {
    const requestUrl = String(url)
    const respond = (body, responseStatus = status) => Promise.resolve({
      ok: ok && responseStatus < 400,
      status: responseStatus,
      json: async () => body,
    })
    if (
      failure
      && options.method === failure.method
      && (!failure.path || requestUrl.includes(failure.path))
    ) {
      return respond(undefined, failure.status ?? 500)
    }
    if (options.method === 'DELETE') {
      return respond(undefined, 204)
    }
    if (options.method === 'PUT') {
      const sent = JSON.parse(options.body)
      const id = Number(requestUrl.split('/').pop())
      const isEdge = requestUrl.includes('/edges/')
      const target = isEdge
        ? edges.find((edge) => edge.id === id)
        : nodes.find((node) => node.id === id) ?? created?.node
      return respond(
        { ...target, ...sent },
        isEdge ? edgeSaveStatus : saveStatus,
      )
    }
    if (options.method === 'POST') {
      return respond(requestUrl.endsWith('/edges') ? connected ?? created?.edge ?? created : created)
    }
    if (requestUrl.endsWith('/edges')) {
      return respond(edges)
    }
    if (requestUrl.endsWith('/nodes')) {
      return respond(nodes)
    }
    const nodeMatch = requestUrl.match(/\/nodes\/(\d+)$/)
    if (nodeMatch) {
      const id = Number(nodeMatch[1])
      return respond([...nodes, created?.node].find((node) => node?.id === id))
    }
    if (requestUrl.match(/\/stories\/\d+$/)) {
      return respond(story)
    }
    return respond(undefined, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const putCalls = (fetchMock) => fetchMock.mock.calls.filter(([, options]) => options?.method === 'PUT')

/** Clicks a chapter's title in the graph. */
const clickGraphNode = (title) => {
  const graph = screen.getByRole('complementary', { name: /story graph/i })
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  fireEvent.click(within(graph).getByRole('button', { name: new RegExp(`^(?:Start)?${escapedTitle}$`) }))
}

describe('StoryGraphPage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the story title and a way back to the story list', async () => {
    stubFetch({ nodes: [] })
    renderPage()

    expect(screen.getByRole('heading', { name: 'Nice Story' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to stories/i })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: /your stories/i })).toHaveAttribute('href', '/my-stories')
    expect(screen.getByRole('button', { name: /open account menu/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /add opening chapter/i })).toBeInTheDocument()
  })

  it('takes the title from the server when the page is opened directly', async () => {
    stubFetch({ story: { id: 3, title: 'Server Title', startNodeId: null }, nodes: [] })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Server Title' })).toBeInTheDocument()
  })

  it('offers log in when nobody is logged in', async () => {
    stubFetch({ nodes: [] })
    renderPage({ user: null })

    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button', { name: /open account menu/i })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /add opening chapter/i })).toBeInTheDocument()
  })

  it('opens the opening chapter in the editor with the graph beside it', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage()

    expect(await screen.findByLabelText(/^chapter title/i)).toHaveValue('Arrival')
    expect(await screen.findByText('Opening text.')).toBeInTheDocument()
    const graph = screen.getByRole('complementary', { name: /story graph/i })
    expect(within(graph).getByText('Arrival')).toBeInTheDocument()
    expect(within(graph).getByText('Tower')).toBeInTheDocument()
    expect(within(graph).getByText('Climb')).toBeInTheDocument()
    expect(within(graph).queryByText(/opening text/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByText('All changes saved')).toBeInTheDocument()
  })

  it('opens the chapter named in the URL', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })

    expect(await screen.findByLabelText(/^chapter title/i)).toHaveValue('Tower')
    expect(await screen.findByText('Climbing text.')).toBeInTheDocument()
  })

  it('falls back to the opening chapter when the URL names an unknown chapter', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=99' })

    expect(await screen.findByLabelText(/^chapter title/i)).toHaveValue('Arrival')
  })

  it('finds the opening chapter from the choices when the story has no start recorded', async () => {
    stubFetch({ story: { id: 3, title: 'Nice Story', startNodeId: null }, nodes: [tower, arrival], edges: [climb] })
    renderPage()

    expect(await screen.findByLabelText(/^chapter title/i)).toHaveValue('Arrival')
  })

  it('opens another chapter when it is clicked in the graph and nothing is unsaved', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    clickGraphNode('Tower')

    await waitFor(() => expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/stories/3?node=2')
  })

  it('saves an edited title and updates the graph', async () => {
    const fetchMock = stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage()
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Arrival (revised)' } })

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const graph = screen.getByRole('complementary', { name: /story graph/i })
    expect(await within(graph).findByText('Arrival (revised)')).toBeInTheDocument()
    expect(screen.getByText('All changes saved')).toBeInTheDocument()
    expect(putCalls(fetchMock)).toHaveLength(1)
    expect(putCalls(fetchMock)[0][0]).toBe('/api/stories/3/nodes/1')
    expect(JSON.parse(putCalls(fetchMock)[0][1].body)).toEqual({
      actorId: 7,
      title: 'Arrival (revised)',
      content: 'Opening text.',
    })
  })

  it('has no branch text field for the opening chapter', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    expect(screen.queryByLabelText(/^branch text/i)).not.toBeInTheDocument()
  })

  it('shows the branch text of the choice leading into the open chapter', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })

    expect(await screen.findByLabelText('Branch text from Arrival')).toHaveValue('Climb')
  })

  it('explains the branch text in a tooltip instead of text under the field', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })
    const field = await screen.findByLabelText('Branch text from Arrival')

    expect(screen.queryByText(/what the reader clicks/i)).not.toBeInTheDocument()
    fireEvent.mouseOver(field)

    expect(await screen.findByRole('tooltip')).toHaveTextContent('What the reader clicks in \u201cArrival\u201d to reach this chapter.')
  })

  it('sizes the branch text box to the label so a long one is not cut short', async () => {
    const longLabel = 'Follow the winding path past the old mill and over the river to the lighthouse'
    stubFetch({
      nodes: [arrival, tower],
      edges: [{ ...climb, label: longLabel }],
    })
    renderPage({ path: '/stories/3?node=2' })
    const field = await screen.findByLabelText('Branch text from Arrival')

    expect(field).toHaveValue(longLabel)
    expect(field.closest('.node-editor-branch').style.getPropertyValue('--label-chars')).toBe(String(longLabel.length))
    // The size follows the text as it is edited.
    fireEvent.change(field, { target: { value: 'Short' } })
    expect(field.closest('.node-editor-branch').style.getPropertyValue('--label-chars')).toBe('5')
  })

  it('does not show the chapter size counter', async () => {
    stubFetch({ nodes: [arrival] })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    expect(screen.queryByText(/bytes/i)).not.toBeInTheDocument()
  })

  it('saves edited branch text and updates the arrow label in the graph', async () => {
    const fetchMock = stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText('Branch text from Arrival'), { target: { value: 'Climb the stairs' } })

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const graph = screen.getByRole('complementary', { name: /story graph/i })
    expect(await within(graph).findByText('Climb the stairs')).toBeInTheDocument()
    expect(screen.getByText('All changes saved')).toBeInTheDocument()
    expect(putCalls(fetchMock)).toHaveLength(1)
    expect(putCalls(fetchMock)[0][0]).toBe('/api/stories/3/edges/10')
    expect(JSON.parse(putCalls(fetchMock)[0][1].body)).toEqual({ actorId: 7, label: 'Climb the stairs' })
  })

  describe('a chapter with several choices leading in', () => {
    const renderVault = () => {
      const fetchMock = stubFetch({
        nodes: [arrival, tower, vault],
        edges: [climb, sneak, descend],
      })
      renderPage({ path: '/stories/3?node=3' })
      return fetchMock
    }

    it('shows the branch text of every choice, named by the chapter it comes from', async () => {
      renderVault()

      expect(await screen.findByLabelText('Branch text from Arrival')).toHaveValue('Sneak in')
      expect(screen.getByLabelText('Branch text from Tower')).toHaveValue('Go down')
      expect(screen.getAllByLabelText(/^branch text from/i)).toHaveLength(2)
    })

    it('saves only the choice that was edited', async () => {
      const fetchMock = renderVault()
      fireEvent.change(await screen.findByLabelText('Branch text from Tower'), { target: { value: 'Drop down' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      const graph = screen.getByRole('complementary', { name: /story graph/i })
      expect(await within(graph).findByText('Drop down')).toBeInTheDocument()
      expect(putCalls(fetchMock).map(([url]) => url)).toEqual(['/api/stories/3/edges/12'])
      expect(screen.getByLabelText('Branch text from Arrival')).toHaveValue('Sneak in')
      expect(screen.getByText('All changes saved')).toBeInTheDocument()
    })

    it('saves several edited choices together', async () => {
      const fetchMock = renderVault()
      fireEvent.change(await screen.findByLabelText('Branch text from Arrival'), { target: { value: 'Slip in' } })
      fireEvent.change(screen.getByLabelText('Branch text from Tower'), { target: { value: 'Drop down' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(screen.getByText('All changes saved')).toBeInTheDocument())
      expect(putCalls(fetchMock).map(([url]) => url)).toEqual([
        '/api/stories/3/edges/11',
        '/api/stories/3/edges/12',
      ])
      const graph = screen.getByRole('complementary', { name: /story graph/i })
      expect(within(graph).getByText('Slip in')).toBeInTheDocument()
      expect(within(graph).getByText('Drop down')).toBeInTheDocument()
    })

    it('counts a change to any of them as unsaved', async () => {
      renderVault()
      fireEvent.change(await screen.findByLabelText('Branch text from Tower'), { target: { value: 'Drop down' } })

      clickGraphNode('Arrival')

      expect(await screen.findByRole('dialog')).toHaveTextContent(/unsaved changes/i)
    })
  })

  it('asks before leaving a chapter whose branch text was changed', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText('Branch text from Arrival'), { target: { value: 'Changed' } })

    clickGraphNode('Arrival')

    expect(await screen.findByRole('dialog')).toHaveTextContent(/unsaved changes/i)
  })

  it('shows an error when the branch text cannot be saved', async () => {
    stubFetch({ nodes: [arrival, tower], edges: [climb], edgeSaveStatus: 400 })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText('Branch text from Arrival'), { target: { value: 'Changed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('at most 250 characters')
    expect(screen.getByLabelText('Branch text from Arrival')).toHaveValue('Changed')
  })

  it('does not allow saving a blank title', async () => {
    stubFetch({ nodes: [arrival] })
    renderPage()
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: '  ' } })

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('shows an error when saving fails and keeps the edits', async () => {
    stubFetch({ nodes: [arrival], saveStatus: 400 })
    renderPage()
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Changed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a chapter title.')
    expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Changed')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
  })

  describe('with unsaved changes', () => {
    async function editTitleThenClickTower() {
      const fetchMock = stubFetch({ nodes: [arrival, tower], edges: [climb] })
      renderPage()
      fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Edited' } })
      clickGraphNode('Tower')
      expect(await screen.findByRole('dialog')).toHaveTextContent(/unsaved changes/i)
      return fetchMock
    }

    it('asks before leaving the chapter, and Cancel keeps the edits', async () => {
      await editTitleThenClickTower()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Edited')
      expect(screen.getByTestId('location')).toHaveTextContent('/stories/3')
      expect(screen.getByTestId('location')).not.toHaveTextContent('node=2')
    })

    it('Discard drops the edits and opens the other chapter', async () => {
      const fetchMock = await editTitleThenClickTower()

      fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower')
      expect(putCalls(fetchMock)).toHaveLength(0)
    })

    it('Save stores the edits and then opens the other chapter', async () => {
      const fetchMock = await editTitleThenClickTower()

      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower')
      expect(putCalls(fetchMock)).toHaveLength(1)
      const graph = screen.getByRole('complementary', { name: /story graph/i })
      expect(within(graph).getByText('Edited')).toBeInTheDocument()
    })

    it('stays on the chapter and shows the error when the save in the dialog fails', async () => {
      stubFetch({ nodes: [arrival, tower], edges: [climb], saveStatus: 400 })
      renderPage()
      fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Edited' } })
      clickGraphNode('Tower')
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }))

      expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Enter a chapter title.')
      expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Edited')
    })

    it('asks before following the page links, and Discard then leaves', async () => {
      await editTitleThenClickTower()
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

      fireEvent.click(screen.getByRole('link', { name: /your stories/i }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(screen.queryByText('Story list')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
      expect(await screen.findByText('Story list')).toBeInTheDocument()
    })

    it('does not ask when clicking the chapter that is already open', async () => {
      stubFetch({ nodes: [arrival, tower], edges: [climb] })
      renderPage()
      fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Edited' } })

      // The graph still shows the saved title until the edit is saved.
      clickGraphNode('Arrival')

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('warns before the tab is closed', async () => {
      stubFetch({ nodes: [arrival] })
      renderPage()
      fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Edited' } })

      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(true)
    })
  })

  it('does not warn before the tab is closed when nothing is unsaved', async () => {
    stubFetch({ nodes: [arrival] })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
  })

  it('fits the story page to one screen so only the panels scroll', async () => {
    stubFetch({ nodes: [arrival] })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    expect(document.querySelector('.story-page')).toBeInTheDocument()
    expect(document.querySelector('.story-page .story-workspace')).toBeInTheDocument()
  })

  describe('collapsing the panels', () => {
    async function renderTwoPanels(path) {
      stubFetch({ nodes: [arrival, tower], edges: [climb] })
      renderPage({ path })
      await screen.findByLabelText(/^chapter title/i)
    }

    const button = (name) => screen.getByRole('button', { name })
    const queryButton = (name) => screen.queryByRole('button', { name })

    it('offers to collapse either panel when both are open', async () => {
      await renderTwoPanels()

      expect(button('Collapse editor')).toBeInTheDocument()
      expect(button('Collapse graph')).toBeInTheDocument()
      expect(queryButton('Expand editor')).not.toBeInTheDocument()
      expect(queryButton('Expand graph')).not.toBeInTheDocument()
    })

    it('collapses the graph to the right and expands it again', async () => {
      await renderTwoPanels()
      const graph = screen.getByRole('complementary', { name: /story graph/i })

      fireEvent.click(button('Collapse graph'))
      expect(graph).not.toBeVisible()
      expect(screen.getByLabelText(/^chapter title/i)).toBeVisible()

      fireEvent.click(button('Expand graph'))
      expect(graph).toBeVisible()
      expect(within(graph).getByText('Tower')).toBeVisible()
    })

    it('collapses the editor to the left and expands it again', async () => {
      await renderTwoPanels()
      const graph = screen.getByRole('complementary', { name: /story graph/i })

      fireEvent.click(button('Collapse editor'))
      expect(screen.getByLabelText(/^chapter title/i)).not.toBeVisible()
      expect(graph).toBeVisible()

      fireEvent.click(button('Expand editor'))
      expect(screen.getByLabelText(/^chapter title/i)).toBeVisible()
    })

    it('only collapses one panel at a time, so one is always showing', async () => {
      await renderTwoPanels()

      fireEvent.click(button('Collapse editor'))
      expect(queryButton('Collapse graph')).not.toBeInTheDocument()
      expect(queryButton('Collapse editor')).not.toBeInTheDocument()
      expect(button('Expand editor')).toBeInTheDocument()

      fireEvent.click(button('Expand editor'))
      fireEvent.click(button('Collapse graph'))
      expect(queryButton('Collapse editor')).not.toBeInTheDocument()
      expect(button('Expand graph')).toBeInTheDocument()
    })

    it('keeps unsaved edits while the editor is collapsed', async () => {
      await renderTwoPanels()
      fireEvent.change(screen.getByLabelText(/^chapter title/i), { target: { value: 'Edited' } })

      fireEvent.click(button('Collapse editor'))
      fireEvent.click(button('Expand editor'))

      expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Edited')
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    })

    it('brings the editor back when a chapter is opened from the graph', async () => {
      await renderTwoPanels()
      fireEvent.click(button('Collapse editor'))

      clickGraphNode('Tower')

      await waitFor(() => expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower'))
      expect(screen.getByLabelText(/^chapter title/i)).toBeVisible()
      expect(button('Collapse editor')).toBeInTheDocument()
    })

    it('remembers which panel was collapsed', async () => {
      localStorage.setItem('story-collapsed-panel', 'graph')
      await renderTwoPanels()

      // A hidden element has no accessible name, so find the graph panel by its label.
      expect(document.querySelector('aside[aria-label="Story graph"]')).not.toBeVisible()
      expect(button('Expand graph')).toBeInTheDocument()

      fireEvent.click(button('Expand graph'))
      expect(localStorage.getItem('story-collapsed-panel')).toBe('')
    })
  })

  it('explains the start, leaf-deletion, and existing-connection constraints', async () => {
    stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2 }],
    })
    renderPage()

    expect(await screen.findByText(/start chapter cannot be deleted/i)).toBeInTheDocument()
    expect(screen.getByText(/only leaf chapters can be deleted/i)).toBeInTheDocument()
    expect(screen.getByText(/only target chapters that already have an incoming choice/i)).toBeInTheDocument()

    const towerCard = screen.getByText('Tower').closest('article')
    fireEvent.click(within(towerCard).getByRole('button', { name: /connect from tower/i }))
    expect(screen.getByText(/choose a different chapter that already has an incoming choice/i))
      .toBeInTheDocument()
  })

  it('shows the load error', async () => {
    stubFetch({ ok: false, status: 404 })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Story not found.')
  })

  it('adds the opening chapter from the empty story and opens it', async () => {
    stubFetch({
      story: { id: 3, title: 'Nice Story', startNodeId: null },
      nodes: [],
      created: { node: { id: 8, storyId: 3, title: 'Arrival', content: '' }, edge: null },
    })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /add opening chapter/i }))
    fireEvent.change(screen.getByLabelText(/chapter title/i), { target: { value: 'Arrival' } })
    fireEvent.click(screen.getByRole('button', { name: /add chapter/i }))

    expect(await screen.findByRole('complementary', { name: /story graph/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add opening chapter/i })).not.toBeInTheDocument()
  })

  it('adds a branch from a chapter in the graph', async () => {
    stubFetch({
      nodes: [arrival],
      created: {
        node: { id: 2, storyId: 3, title: 'Tower', content: '' },
        edge: climb,
      },
    })
    renderPage()
    await screen.findByLabelText(/^chapter title/i)

    fireEvent.click(screen.getByRole('button', { name: /add branch/i }))
    expect(screen.getByRole('heading', { name: 'Add a branch' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Climb' } })
    fireEvent.change(screen.getByLabelText(/chapter title/i, { selector: '#chapter-title' }), { target: { value: 'Tower' } })
    fireEvent.click(screen.getByRole('button', { name: /add chapter/i }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const graph = screen.getByRole('complementary', { name: /story graph/i })
    expect(within(graph).getByText('Tower')).toBeInTheDocument()
    expect(within(graph).getByText('Climb')).toBeInTheDocument()
    // The new chapter is opened so it can be written straight away.
    await waitFor(() => expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower'))
  })

  it('confirms deletion of a leaf chapter and updates the graph', async () => {
    stubFetch({
      nodes: [{ id: 1, title: 'Arrival', content: '' }, { id: 2, title: 'Tower', content: '' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb' }],
    })
    renderPage()

    await screen.findByText('Tower')
    const towerCard = screen.getByText('Tower').closest('article')
    fireEvent.click(within(towerCard).getByRole('button', { name: /delete chapter tower/i }))
    expect(screen.getByRole('heading', { name: /delete chapter/i })).toBeInTheDocument()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /delete chapter/i }))
    })

    expect(screen.queryByText('Tower')).not.toBeInTheDocument()
    expect(screen.getByText('Arrival')).toBeInTheDocument()
  })

  it('asks before deleting the open dirty chapter and can cancel the deletion', async () => {
    const fetchMock = stubFetch({
      nodes: [arrival, tower],
      edges: [climb],
    })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Tower revised' } })

    const graph = screen.getByRole('complementary', { name: /story graph/i })
    fireEvent.click(within(graph).getByRole('button', { name: /delete chapter tower/i }))
    fireEvent.click(screen.getByRole('button', { name: /delete chapter/i }))
    const unsavedDialog = await screen.findByRole('dialog', { name: /unsaved changes/i })
    expect(unsavedDialog).toBeInTheDocument()

    fireEvent.click(within(unsavedDialog).getByRole('button', { name: /cancel/i }))

    expect(screen.getByLabelText(/^chapter title/i)).toHaveValue('Tower revised')
    expect(within(graph).getByText('Tower')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  })

  it('saves dirty edits before deleting the open chapter and selects the start chapter', async () => {
    const fetchMock = stubFetch({
      nodes: [arrival, tower],
      edges: [climb],
    })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Tower revised' } })

    const graph = screen.getByRole('complementary', { name: /story graph/i })
    fireEvent.click(within(graph).getByRole('button', { name: /delete chapter tower/i }))
    fireEvent.click(screen.getByRole('button', { name: /delete chapter/i }))
    const unsavedDialog = await screen.findByRole('dialog', { name: /unsaved changes/i })
    fireEvent.click(within(unsavedDialog).getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/stories/3?node=1'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /unsaved changes/i })).not.toBeInTheDocument())
    expect(within(screen.getByRole('complementary', { name: /story graph/i }))
      .queryByText('Tower')).not.toBeInTheDocument()
    const mutations = fetchMock.mock.calls
      .filter(([, options]) => ['PUT', 'DELETE'].includes(options?.method))
      .map(([, options]) => options.method)
    expect(mutations).toEqual(['PUT', 'DELETE'])
  })

  it('discards dirty edits before deleting the open chapter', async () => {
    const fetchMock = stubFetch({ nodes: [arrival, tower], edges: [climb] })
    renderPage({ path: '/stories/3?node=2' })
    fireEvent.change(await screen.findByLabelText(/^chapter title/i), { target: { value: 'Unsaved title' } })

    const graph = screen.getByRole('complementary', { name: /story graph/i })
    fireEvent.click(within(graph).getByRole('button', { name: /delete chapter tower/i }))
    fireEvent.click(screen.getByRole('button', { name: /delete chapter/i }))
    const unsavedDialog = await screen.findByRole('dialog', { name: /unsaved changes/i })
    fireEvent.click(within(unsavedDialog).getByRole('button', { name: /discard/i }))

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/stories/3?node=1'))
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false)
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(true)
  })

  it('shows a delete error and keeps the leaf when deletion fails', async () => {
    stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2 }],
      failure: { method: 'DELETE', path: '/nodes/2' },
    })
    renderPage()

    await screen.findByText('Tower')
    fireEvent.click(within(screen.getByText('Tower').closest('article'))
      .getByRole('button', { name: /delete chapter tower/i }))
    fireEvent.click(screen.getByRole('button', { name: /delete chapter/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with status 500.')
    expect(screen.getByText('Tower')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /delete chapter/i })).toBeInTheDocument()
  })

  it('connects existing chapters when the destination already has an incoming choice', async () => {
    stubFetch({
      nodes: [
        { id: 1, title: 'Arrival', content: '' },
        { id: 2, title: 'Tower', content: '' },
        { id: 3, title: 'Cellar', content: '' },
      ],
      edges: [
        { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb' },
        { id: 11, fromNodeId: 1, toNodeId: 3, label: 'Descend' },
      ],
      connected: { id: 12, fromNodeId: 2, toNodeId: 3, label: 'Return', displayOrder: 0 },
    })
    renderPage()

    await screen.findByText('Tower')
    const towerCard = screen.getByText('Tower').closest('article')
    fireEvent.click(within(towerCard).getByRole('button', { name: /connect/i }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Cellar' }))
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Return' } })
    fireEvent.click(screen.getByRole('button', { name: /connect chapters/i }))

    expect(await screen.findByText('Return')).toBeInTheDocument()
  })

  it('shows a connection error and leaves edges unchanged when connecting fails', async () => {
    stubFetch({
      nodes: [
        { id: 1, title: 'Arrival' },
        { id: 2, title: 'Tower' },
        { id: 3, title: 'Cellar' },
      ],
      edges: [
        { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb' },
        { id: 11, fromNodeId: 1, toNodeId: 3, label: 'Descend' },
      ],
      failure: { method: 'POST', path: '/edges' },
    })
    renderPage()

    await screen.findByText('Tower')
    fireEvent.click(within(screen.getByText('Tower').closest('article'))
      .getByRole('button', { name: /connect from tower/i }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Cellar' }))
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Return' } })
    fireEvent.click(screen.getByRole('button', { name: /connect chapters/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed with status 500.')
    expect(screen.queryByText('Return')).not.toBeInTheDocument()
    expect(screen.getByText('Climb')).toBeInTheDocument()
    expect(screen.getByText('Descend')).toBeInTheDocument()
  })
})
