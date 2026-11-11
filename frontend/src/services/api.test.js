import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  changePassword,
  changeUsername,
  createNode,
  createEdge,
  createStory,
  createUser,
  deleteNode,
  getEdges,
  getNodes,
  getPublicStories,
  getTags,
  setStoryTags,
  getStories,
  login,
  updateNode,
  updateStory,
} from './api'
import { getAccessToken, setAccessToken } from '../auth/accessToken'

// This is the test for the login api service. It verifies that the login function correctly posts 
// credentials to the server and handles responses appropriately. 
describe('login API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // Test case for successful login
  it('posts credentials to the Spring Boot login endpoint', async () => {
    const responseBody = { id: 7, username: 'alice' }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => responseBody,
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(login({ username: 'alice', password: 'secret123' })).resolves
      .toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'secret123' }),
    })
  })

  // Test case for invalid credentials
  it('reports invalid credentials when the server responds with 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 401 }),
    )

    await expect(login({ username: 'alice', password: 'incorrect' })).rejects
      .toThrow('Invalid username or password.')
  })
})

// Tests for the stories api service
describe('stories API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('gets the stories of a user', async () => {
    const responseBody = [{ id: 1, title: 'Tale', role: 'owner' }]
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(getStories(7)).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories', {
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('posts a new story for the user', async () => {
    const responseBody = { id: 3, title: 'Tale', role: 'owner' }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      createStory(7, { title: 'Tale', description: 'd', visibility: 'PUBLIC' }),
    ).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Tale', description: 'd', visibility: 'PUBLIC' }),
    })
  })

  it('reports a title problem when the server responds with 400', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }))

    await expect(createStory(7, { title: '' })).rejects.toThrow(/title/i)
  })

  it('falls back to a generic message for other errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))

    await expect(getStories(7)).rejects.toThrow('Request failed with status 500.')
  })
})

// Tests for the create user api service
describe('create user API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts a new user', async () => {
    const responseBody = { id: 1, username: 'alice', email: 'a@x.com' }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createUser({ username: 'alice', email: 'a@x.com', password: 'pw' }))
      .resolves.toEqual(responseBody)
    expect(fetchMock).toHaveBeenCalledWith('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', email: 'a@x.com', password: 'pw' }),
    })
  })

  it('reports a taken username or email on 409', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409 }))

    await expect(createUser({ username: 'a', email: 'b', password: 'c' }))
      .rejects.toThrow(/already taken/i)
  })
})

// Tests for the change username api service
describe('change username API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('puts the new username and returns the updated user', async () => {
    const responseBody = { id: 7, username: 'alicia', email: 'a@x.com' }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(changeUsername(7, { username: 'alicia' })).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/username', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alicia' }),
    })
  })

  it('reports a taken username when the server responds with 409', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409 }))

    await expect(changeUsername(7, { username: 'bob' })).rejects.toThrow('That username is already taken.')
  })

  it('reports a username problem when the server responds with 400', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }))

    await expect(changeUsername(7, { username: '' })).rejects.toThrow(/username/i)
  })

  it('reports a missing user when the server responds with 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))

    await expect(changeUsername(7, { username: 'alicia' })).rejects.toThrow('User not found.')
  })

  it('reports when the authenticated user does not match the route', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))

    await expect(changeUsername(7, { username: 'alicia' }))
      .rejects.toThrow(/cannot change another user's username/i)
  })
})

// Tests for the change password api service
describe('change password API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('puts the current and new passwords', async () => {
    // A successful change returns 204 with no body, so the mock has no json method
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    await changePassword(7, { currentPassword: 'old-pw', newPassword: 'new-pw' })

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'old-pw', newPassword: 'new-pw' }),
    })
  })

  it('reports a wrong current password when the server responds with 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))

    await expect(changePassword(7, { currentPassword: 'wrong', newPassword: 'new-pw' }))
      .rejects.toThrow(/current password is incorrect/i)
  })

  it('reports a password problem when the server responds with 400', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }))

    await expect(changePassword(7, { currentPassword: 'old-pw', newPassword: 'old-pw' }))
      .rejects.toThrow(/password/i)
  })

  it('falls back to a generic message for other errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))

    await expect(changePassword(7, { currentPassword: 'old-pw', newPassword: 'new-pw' }))
      .rejects.toThrow()
  })
})

// Tests for loading, creating, editing, and deleting chapters
describe('story graph API service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('gets the chapters of a story', async () => {
    const responseBody = [{ id: 1, title: 'Arrival', content: '' }]
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(getNodes(3)).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/nodes', {
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('gets the choices of a story', async () => {
    const responseBody = [{ id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb', displayOrder: 0 }]
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(getEdges(3)).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/edges', {
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('reports a missing story when loading chapters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))

    await expect(getNodes(3)).rejects.toThrow('Story not found.')
  })

  it('reports when the user cannot access a story', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))

    await expect(getNodes(3)).rejects.toThrow(/do not have permission to access this story/i)
  })

  it('posts the opening chapter without a parent', async () => {
    const responseBody = { node: { id: 1, title: 'Arrival', content: '' }, edge: null }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createNode(3, { title: 'Arrival' })).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/nodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Arrival', content: '' }),
    })
  })

  it('posts a branch with the chapter it leaves and the choice text', async () => {
    const responseBody = {
      node: { id: 2, title: 'Tower', content: '' },
      edge: { id: 10, fromNodeId: 1, toNodeId: 2, label: 'Climb', displayOrder: 0 },
    }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createNode(3, {
      title: 'Tower',
      content: 'Hidden climb.',
      fromNodeId: 1,
      label: 'Climb',
    })).resolves.toEqual(responseBody)

    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/nodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Tower',
        content: 'Hidden climb.',
        fromNodeId: 1,
        label: 'Climb',
      }),
    })
  })

  it('reports a chapter problem when the server responds with 400', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }))

    await expect(createNode(3, { title: '' })).rejects.toThrow(/chapter title/i)
  })

  it('updates a chapter', async () => {
    const updated = { id: 2, title: 'The Tower', content: 'A new climb.' }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => updated })
    vi.stubGlobal('fetch', fetchMock)

    await expect(updateNode(3, 2, { actorId: 7, title: updated.title, content: updated.content }))
      .resolves.toEqual(updated)
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/nodes/2', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId: 7, title: updated.title, content: updated.content }),
    })
  })

  it('deletes a chapter with a 204 response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(deleteNode(3, 2)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/nodes/2', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it('creates a choice between existing chapters', async () => {
    const edge = { id: 12, fromNodeId: 1, toNodeId: 3, label: 'Return', displayOrder: 1 }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => edge })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createEdge(3, { actorId: 7, fromNodeId: 1, toNodeId: 3, label: 'Return' }))
      .resolves.toEqual(edge)
    expect(fetchMock).toHaveBeenCalledWith('/api/stories/3/edges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId: 7, fromNodeId: 1, toNodeId: 3, label: 'Return' }),
    })
  })
})

// Tests for updating story meta data
describe('update story API service', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('puts the new fields and returns the updated story', async () => {
    const responseBody = { id: 3, title: 'New', status: 'PUBLISHED' }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => responseBody })
    vi.stubGlobal('fetch', fetchMock)

    await expect(updateStory(7, 3, { title: 'New', description: 'd', status: 'PUBLISHED' }))
      .resolves.toEqual(responseBody)
    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories/3', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New', description: 'd', status: 'PUBLISHED' }),
    })

  })

  it('reports a permission problem on 403', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))
    await expect(updateStory(7, 3, { title: 'x', status: 'DRAFT' })).rejects.toThrow(/permission/i)
  })
})

describe('authenticated API requests', () => {
  afterEach(() => {
    setAccessToken(null)
    vi.unstubAllGlobals()
  })

  it('attaches the in-memory access token to protected API requests', async () => {
    setAccessToken('test-token')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] })
    vi.stubGlobal('fetch', fetchMock)

    await getStories(7)

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories', {
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-token',
      },
    })
    expect(getAccessToken()).toBe('test-token')
  })
})
// Tests for the public story browse and search request
describe('getPublicStories', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks for the first page by default', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) })
    vi.stubGlobal('fetch', fetchMock)

    await getPublicStories()

    expect(fetchMock.mock.calls[0][0]).toBe('/api/stories?page=0&size=20')
  })

  it('sends the page, search text and each tag', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) })
    vi.stubGlobal('fetch', fetchMock)

    await getPublicStories({ page: 2, size: 5, query: ' dragon ', tags: ['fantasy', 'sci-fi'] })

    expect(fetchMock.mock.calls[0][0])
      .toBe('/api/stories?page=2&size=5&q=dragon&tags=fantasy&tags=sci-fi')
  })
})

// Test for loading the tag list
describe('getTags', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the tags from the tags endpoint', async () => {
    const tags = [{ id: 1, name: 'fantasy' }]
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => tags })
    vi.stubGlobal('fetch', fetchMock)

    await expect(getTags()).resolves.toEqual(tags)

    expect(fetchMock.mock.calls[0][0]).toBe('/api/tags')
  })
})

// Test for saving a story's tags
describe('setStoryTags', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('puts the tag names on the story', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 3 }) })
    vi.stubGlobal('fetch', fetchMock)

    await setStoryTags(7, 3, ['fantasy', 'horror'])

    expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories/3/tags', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: ['fantasy', 'horror'] }),
    })
  })

  it('explains a permission error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))

    await expect(setStoryTags(7, 3, [])).rejects.toThrow(/permission/i)
  })
})
