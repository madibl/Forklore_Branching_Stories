import { getAccessToken } from '../auth/accessToken'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

// This sets up the API request function with the base URL and default headers so that all
// API requests can be called with this function. errorMessages maps an HTTP status to the message
// shown to the user when the server responds with that status.
async function request(path, options = {}, errorMessages = {}) {
  const accessToken = getAccessToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  })

  if (!response.ok) {
    throw new Error(
      errorMessages[response.status]
        ?? (response.status === 403
          ? 'You do not have permission to access this story.'
          : `Request failed with status ${response.status}.`),
    )
  }

  if (response.status === 204) {
    return undefined
  }

  return response.json()
}

// This function calls the login API endpoint with the provided username and password
export function login({ username, password }) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  }, {
    400: 'Please enter a username and password.',
    401: 'Invalid username or password.',
  })
}

// This function gets every story the user owns or collaborates on
export function getStories(userId) {
  return request(`/api/users/${userId}/stories`, {}, {
    404: 'User not found.',
  })
}

// This function loads one page of public, published stories for the discovery page, newest first.
// query is optional text to find in the title or description; tags is an optional list of tag
// names the story must all have. Returns { items, page, size, totalElements, totalPages }.
export function getPublicStories({ page = 0, size = 20, query = '', tags = [] } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (query.trim()) {
    params.set('q', query.trim())
  }
  tags.forEach((tag) => params.append('tags', tag))
  return request(`/api/stories?${params}`, {}, {
    400: 'Those search options are not valid.',
  })
}

// This function loads every available tag, sorted by name, as [{ id, name }]
export function getTags() {
  return request('/api/tags')
}

// This function creates a draft story owned by the user and returns the new story
export function createStory(userId, { title, description, visibility }) {
  return request(`/api/users/${userId}/stories`, {
    method: 'POST',
    body: JSON.stringify({ title, description, visibility }),
  }, {
    400: 'Please enter a title of at most 1000 characters.',
    404: 'User not found.',
  })
}

// This function replaces the tags on a story with the given tag names and returns the updated story
export function setStoryTags(userId, storyId, tags) {
  return request(`/api/users/${userId}/stories/${storyId}/tags`, {
    method: 'PUT',
    body: JSON.stringify({ tags }),
  }, {
    400: 'One of the chosen tags no longer exists.',
    403: 'You do not have permission to change this story\'s tags.',
    404: 'Story not found.',
  })
}

// This function changes a story's title, description and status and returns the updated story
export function updateStory(userId, storyId, { title, description, status }) {
  return request(`/api/users/${userId}/stories/${storyId}`, {
    method: 'PUT',
    body: JSON.stringify({ title, description, status }),
  }, {
    400: 'Please enter a title of at most 1000 characters.',
    403: 'You do not have permission to edit this story.',
    404: 'Story not found.',
  })
}

/**
 * Changes a user's password. Throws an Error with a message safe to show the user if the server
 * rejects the request.
 */
export async function changePassword(userId, { currentPassword, newPassword }) {
  return request(`/api/users/${userId}/password`, {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  }, {
    400: 'The new password must be different from the current one and at most 72 characters.',
    401: 'Current password is incorrect.',
    403: 'You cannot change another user\'s password.',
  })
}

// This function changes the user's username and returns the updated user
export function changeUsername(userId, { username }) {
  return request(`/api/users/${userId}/username`, {
    method: 'PUT',
    body: JSON.stringify({ username }),
  }, {
    400: 'Please enter a username of at most 50 characters.',
    403: 'You cannot change another user\'s username.',
    404: 'User not found.',
    409: 'That username is already taken.',
  })
}

// Loads one story's details, including startNodeId (null until the opening chapter exists).
export function getStory(storyId) {
  return request(`/api/stories/${storyId}`, {}, {
    404: 'Story not found.',
  })
}

// Loads one chapter, including its text, so the editor can show it.
export function getNode(storyId, nodeId) {
  return request(`/api/stories/${storyId}/nodes/${nodeId}`, {}, {
    404: 'Chapter not found.',
  })
}

/**
 * Saves a chapter's title and text. Both are always sent: the server replaces them together.
 * content is Markdown and may not exceed 65,535 bytes.
 */
export function updateNode(storyId, nodeId, { actorId, title, content }) {
  return request(`/api/stories/${storyId}/nodes/${nodeId}`, {
    method: 'PUT',
    body: JSON.stringify({ actorId, title, content }),
  }, {
    400: 'Enter a chapter title. The chapter text may be at most 65,535 bytes.',
    403: 'You do not have permission to edit this story.',
    404: 'Chapter not found.',
  })
}
// Loads every chapter in a story.
export function getNodes(storyId) {
  return request(`/api/stories/${storyId}/nodes`, {}, {
    404: 'Story not found.',
  })
}

// Loads every choice connecting chapters in a story.
export function getEdges(storyId) {
  return request(`/api/stories/${storyId}/edges`, {}, {
    404: 'Story not found.',
  })
}

/**
 * Changes the branch text (the choice shown on the arrow into a chapter). A blank label clears it.
 * The label may be at most 250 characters.
 */
export function updateEdge(storyId, edgeId, { actorId, label }) {
  return request(`/api/stories/${storyId}/edges/${edgeId}`, {
    method: 'PUT',
    body: JSON.stringify({ actorId, label }),
  }, {
    400: 'The branch text may be at most 250 characters.',
    403: 'You do not have permission to edit this story.',
    404: 'Branch not found.',
  })
}

/**
 * Creates a chapter. fromNodeId is omitted only for the opening chapter. Every later chapter
 * must name the chapter it branches from, and the edge label is the choice text.
 */
export function createNode(storyId, { title, content, fromNodeId, label }) {
  const body = { title, content: content ?? '' }
  if (fromNodeId != null) {
    body.fromNodeId = fromNodeId
    body.label = label ?? null
  }
  return request(`/api/stories/${storyId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, {
    400: 'Check the chapter title, and branch from an existing chapter.',
    403: 'You do not have permission to edit this story.',
    404: 'Story not found.',
  })
}

/** Deletes a leaf chapter and all choices leading to it. */
export function deleteNode(storyId, nodeId, actorId) {
  const query = actorId == null ? '' : `?actorId=${actorId}`
  return request(`/api/stories/${storyId}/nodes/${nodeId}${query}`, { method: 'DELETE' }, {
    400: 'Only non-start chapters without branches can be deleted.',
    403: 'You do not have permission to edit this story.',
    404: 'Chapter or story not found.',
  })
}

/** Connects two existing chapters with a choice. */
export function createEdge(storyId, { actorId, fromNodeId, toNodeId, label }) {
  return request(`/api/stories/${storyId}/edges`, {
    method: 'POST',
    body: JSON.stringify({ actorId, fromNodeId, toNodeId, label }),
  }, {
    400: 'Choose two different chapters in this story.',
    403: 'You do not have permission to edit this story.',
    404: 'Story not found.',
  })
}

// This function creates a new user account and returns the created user (without the password)
export function createUser({ username, email, password }) {
  return request('/api/users', {
    method: 'POST',
    body: JSON.stringify({ username, email, password }),
  }, {
    400: 'Please fill in every field. Username max 50 characters, email max 255, password max 72.',
    409: 'That username or email is already taken.',
  })
}

// Lists the owner first, then every collaborator. Any member of the story may ask.
export function getCollaborators(storyId, actorId) {
  return request(`/api/stories/${storyId}/collaborators?actorId=${actorId}`, {}, {
    403: 'You are not part of this story.',
    404: 'Story not found.',
  })
}

// Adds a user by username. Only the owner may do this, and role may not be OWNER.
export function addCollaborator(storyId, { actorId, username, role }) {
  return request(`/api/stories/${storyId}/collaborators`, {
    method: 'POST',
    body: JSON.stringify({ actorId, username, role }),
  }, {
    400: 'Enter a username and choose a role.',
    403: 'Only the owner can add collaborators.',
    404: 'No user with that username.',
    409: 'That user is already part of this story.',
  })
}

// Changes a role. Role OWNER transfers the story and demotes the old owner to editor.
export function changeCollaboratorRole(storyId, userId, { actorId, role }) {
  return request(`/api/stories/${storyId}/collaborators/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ actorId, role }),
  }, {
    400: 'That role cannot be set.',
    403: 'Only the owner can change roles.',
    404: 'Collaborator not found.',
  })
}

// The owner may remove anyone; a collaborator may remove themselves.
export function removeCollaborator(storyId, userId, actorId) {
  return request(`/api/stories/${storyId}/collaborators/${userId}?actorId=${actorId}`, {
    method: 'DELETE',
  }, {
    400: 'The owner cannot be removed. Transfer ownership first.',
    403: 'Only the owner can remove other people.',
    404: 'Collaborator not found.',
  })
}
