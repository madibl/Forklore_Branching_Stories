import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../../auth/context'
import { useStoryGraph } from './useStoryGraph'

const alice = { id: 7, username: 'alice' }

/**
 * Renders the useStoryGraph hook with the given user and storyId.
 * @param {Object} user - The user object to provide in the AuthContext.
 * @param {number} storyId - The ID of the story to use in the hook.
 * @returns The result of rendering the hook.
 */
function renderGraphHook(user = alice, storyId = 1) {
  return renderHook(() => useStoryGraph(storyId), {
    wrapper: ({ children }) => (
      <AuthContext.Provider value={{ user, setUser: vi.fn() }}>
        {children}
      </AuthContext.Provider>
    ),
  })
}

/**
 * Stubs the global fetch function to return predefined responses for nodes and edges.
 * @param {Object} options configured mock data and an optional failing mutation
 * @returns the fetch mock function
 */
function stubFetch({
  nodes = [],
  edges = [],
  created,
  updated,
  connected,
  failure,
} = {}) {
  const fetchMock = vi.fn((url, options = {}) => {
    const isEdges = String(url).includes('/edges')
    if (
      failure
      && options.method === failure.method
      && (!failure.path || String(url).includes(failure.path))
    ) {
      return Promise.resolve({ ok: false, status: failure.status ?? 400 })
    }
    if (options.method === 'DELETE') {
      return Promise.resolve({ ok: true, status: 204 })
    }
    const body = options.method === 'PUT'
      ? updated
      : options.method === 'POST'
        ? isEdges ? connected : created
        : isEdges ? edges : nodes
    return Promise.resolve({ ok: true, json: async () => body })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/**
 * Test suite for the useStoryGraph hook.
 */
describe('useStoryGraph', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the chapters and the choices', async () => {
    const nodes = [{ id: 1, title: 'Arrival', content: '' }]
    const edges = []
    const fetchMock = stubFetch({ nodes, edges })
    const { result } = renderGraphHook()

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.nodes).toEqual(nodes)
    expect(result.current.edges).toEqual(edges)
    expect(result.current.error).toBe('')
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/nodes', {
      headers: { 'Content-Type': 'application/json' },
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/edges', {
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('reports a load failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    const { result } = renderGraphHook()

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.error).toBe('Story not found.')
    expect(result.current.nodes).toEqual([])
  })

  it('creates the opening chapter with an empty body', async () => {
    const created = { node: { id: 4, title: 'Arrival', content: '' }, edge: null }
    const fetchMock = stubFetch({ created })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      await result.current.addChapter({ fromNodeId: null, title: 'Arrival', label: null })
    })

    expect(result.current.nodes).toEqual([created.node])
    expect(result.current.edges).toEqual([])
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/nodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Arrival', content: '' }),
    })
  })

  it('adds a branch onto the chapter it comes from', async () => {
    const created = {
      node: { id: 2, title: 'Tower', content: '' },
      edge: { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb', displayOrder: 0 },
    }
    stubFetch({
      nodes: [{ id: 1, title: 'Arrival', content: '' }],
      created,
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(1))

    await act(async () => {
      await result.current.addChapter({ fromNodeId: 1, title: 'Tower', label: 'Climb' })
    })

    expect(result.current.nodes.map((node) => node.title)).toEqual(['Arrival', 'Tower'])
    expect(result.current.edges).toEqual([created.edge])
  })

  it('refuses a branch while the story has no chapters', async () => {
    stubFetch()
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await expect(act(async () => {
      await result.current.addChapter({ fromNodeId: 1, title: 'Tower', label: 'Climb' })
    })).rejects.toThrow(/opening chapter/i)
  })

  it('refuses an opening chapter once the story has chapters', async () => {
    stubFetch({ nodes: [{ id: 1, title: 'Arrival', content: '' }] })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(1))

    await expect(act(async () => {
      await result.current.addChapter({ fromNodeId: null, title: 'Another', label: null })
    })).rejects.toThrow(/must branch/i)
  })

  it('refuses to add a chapter when nobody is logged in', async () => {
    stubFetch()
    const { result } = renderGraphHook(null)
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await expect(act(async () => {
      await result.current.addChapter({ fromNodeId: null, title: 'Arrival', label: null })
    })).rejects.toThrow(/log in/i)
  })

  it('replaces a chapter with its saved version', async () => {
    stubFetch({
      nodes: [
        { id: 1, title: 'Arrival', content: '' },
        { id: 2, title: 'Tower', content: '' },
      ],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(2))

    act(() => result.current.updateChapter({ id: 2, title: 'Tower (revised)', content: 'Text.' }))

    expect(result.current.nodes).toEqual([
      { id: 1, title: 'Arrival', content: '' },
      { id: 2, title: 'Tower (revised)', content: 'Text.' },
    ])
  })

  it('replaces a choice with its saved version', async () => {
    const original = { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb' }
    stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [original],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.edges).toEqual([original]))

    act(() => result.current.updateChoice({ ...original, label: 'Climb the stairs' }))

    expect(result.current.edges).toEqual([{ ...original, label: 'Climb the stairs' }])
  })

  it('deletes a non-start leaf and its incoming choices', async () => {
    const fetchMock = stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb' }],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(2))

    await act(async () => {
      await result.current.removeChapter(2)
    })

    expect(result.current.nodes.map((node) => node.id)).toEqual([1])
    expect(result.current.edges).toEqual([])
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/nodes/2?actorId=7', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('deletes a leaf and every incoming choice when it has multiple parents', async () => {
    const fetchMock = stubFetch({
      nodes: [
        { id: 1, title: 'Arrival' },
        { id: 2, title: 'Tower' },
        { id: 3, title: 'Cellar' },
        { id: 4, title: 'Ending' },
      ],
      edges: [
        { id: 10, fromNodeId: 1, toNodeId: 2 },
        { id: 11, fromNodeId: 1, toNodeId: 3 },
        { id: 12, fromNodeId: 2, toNodeId: 4 },
        { id: 13, fromNodeId: 3, toNodeId: 4 },
      ],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(4))

    await act(async () => {
      await result.current.removeChapter(4)
    })

    expect(result.current.nodes.map((node) => node.id)).toEqual([1, 2, 3])
    expect(result.current.edges.map((edge) => edge.id)).toEqual([10, 11])
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/nodes/4?actorId=7', expect.objectContaining({
      method: 'DELETE',
    }))
  })

  it.each([
    ['the start chapter', [{ id: 1, title: 'Arrival' }], [], 1],
    [
      'a chapter with children',
      [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      [{ id: 10, fromNodeId: 1, toNodeId: 2 }],
      1,
    ],
  ])('refuses to delete %s', async (_description, nodes, edges, nodeId) => {
    const fetchMock = stubFetch({ nodes, edges })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(nodes.length))

    await expect(act(async () => {
      await result.current.removeChapter(nodeId)
    })).rejects.toThrow(/non-start leaf/i)
    expect(fetchMock).not.toHaveBeenCalledWith(
      `/api/stories/1/nodes/${nodeId}`,
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('connects a source to an existing chapter that already has an incoming choice', async () => {
    const edge = { id: 12, fromNodeId: 2, toNodeId: 3, label: 'Return', displayOrder: 0 }
    const fetchMock = stubFetch({
      nodes: [
        { id: 1, title: 'Arrival' },
        { id: 2, title: 'Tower' },
        { id: 3, title: 'Cellar' },
      ],
      edges: [
        { id: 10, fromNodeId: 1, toNodeId: 2 },
        { id: 11, fromNodeId: 1, toNodeId: 3 },
      ],
      connected: edge,
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(3))

    await act(async () => {
      await result.current.connectChapters({ fromNodeId: 2, toNodeId: 3, label: 'Return' })
    })

    expect(result.current.edges).toContainEqual(edge)
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/1/edges', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ actorId: 7, fromNodeId: 2, toNodeId: 3, label: 'Return' }),
    }))
  })

  it('refuses a connection to a chapter with no incoming choice', async () => {
    const fetchMock = stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2 }],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(2))

    await expect(act(async () => {
      await result.current.connectChapters({ fromNodeId: 2, toNodeId: 1, label: 'Loop back' })
    })).rejects.toThrow(/already has an incoming/i)
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/stories/1/edges',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it.each([
    ['a self-connection', 2, 2, /different existing chapter/i],
    ['a duplicate connection', 1, 2, /already connected/i],
  ])('refuses %s', async (_description, fromNodeId, toNodeId, message) => {
    const fetchMock = stubFetch({
      nodes: [{ id: 1, title: 'Arrival' }, { id: 2, title: 'Tower' }],
      edges: [{ id: 10, fromNodeId: 1, toNodeId: 2 }],
    })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(2))

    await expect(act(async () => {
      await result.current.connectChapters({ fromNodeId, toNodeId, label: 'Again' })
    })).rejects.toThrow(message)
    expect(result.current.edges).toEqual([{ id: 10, fromNodeId: 1, toNodeId: 2 }])
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/stories/1/edges',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it.each([
    ['delete', { method: 'DELETE', path: '/nodes/2' }],
    ['connect', { method: 'POST', path: '/edges' }],
  ])('keeps graph data unchanged when a %s request fails', async (action, failure) => {
    const nodes = [
      { id: 1, title: 'Arrival', content: '' },
      { id: 2, title: 'Tower', content: 'Keep this text.' },
      { id: 3, title: 'Cellar', content: '' },
    ]
    const edges = [
      { id: 10, fromNodeId: 1, toNodeId: 2 },
      { id: 11, fromNodeId: 1, toNodeId: 3 },
    ]
    stubFetch({ nodes, edges, failure: { ...failure, status: 500 } })
    const { result } = renderGraphHook()
    await waitFor(() => expect(result.current.nodes).toHaveLength(3))

    await expect(act(async () => {
      if (action === 'delete') {
        await result.current.removeChapter(2)
      } else {
        await result.current.connectChapters({ fromNodeId: 2, toNodeId: 3, label: 'Return' })
      }
    })).rejects.toThrow('Request failed with status 500.')

    expect(result.current.nodes).toEqual(nodes)
    expect(result.current.edges).toEqual(edges)
  })
})
