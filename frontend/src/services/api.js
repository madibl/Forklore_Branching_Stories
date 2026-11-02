const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

// This sets up the API request function with the base URL and default headers so that all
// API requests can be called with this function. errorMessages maps an HTTP status to the message
// shown to the user when the server responds with that status.
async function request(path, options = {}, errorMessages = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  if (!response.ok) {
    throw new Error(
      errorMessages[response.status] ?? `Request failed with status ${response.status}.`,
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
  const response = await fetch(`/api/users/${userId}/password`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  })

  if (response.status === 401) {
    throw new Error('Current password is incorrect.')
  }
  if (response.status === 400) {
    throw new Error('The new password must be different from the current one and at most 72 characters.')
  }
  if (!response.ok) {
    throw new Error('Unable to change the password. Please try again.')
  }
}

// This function changes the user's username and returns the updated user
export function changeUsername(userId, { username }) {
  return request(`/api/users/${userId}/username`, {
    method: 'PUT',
    body: JSON.stringify({ username }),
  }, {
    400: 'Please enter a username of at most 50 characters.',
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
export function updateNode(storyId, nodeId, { title, content }) {
  return request(`/api/stories/${storyId}/nodes/${nodeId}`, {
    method: 'PUT',
    body: JSON.stringify({ title, content }),
  }, {
    400: 'Enter a chapter title. The chapter text may be at most 65,535 bytes.',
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
export function updateEdge(storyId, edgeId, { label }) {
  return request(`/api/stories/${storyId}/edges/${edgeId}`, {
    method: 'PUT',
    body: JSON.stringify({ label }),
  }, {
    400: 'The branch text may be at most 250 characters.',
    404: 'Branch not found.',
  })
}

/**
 * Creates a chapter. fromNodeId is omitted only for the opening chapter. Every later chapter
 * must name the chapter it branches from, and the edge label is the choice text.
 */
export function createNode(storyId, { authorId, title, content, fromNodeId, label }) {
  const body = { authorId, title, content: content ?? '' }
  if (fromNodeId != null) {
    body.fromNodeId = fromNodeId
    body.label = label ?? null
  }
  return request(`/api/stories/${storyId}/nodes`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, {
    400: 'Check the chapter title, and branch from an existing chapter.',
    404: 'Story not found.',
  })
}

/** Deletes a leaf chapter and all choices leading to it. */
export function deleteNode(storyId, nodeId) {
  return request(`/api/stories/${storyId}/nodes/${nodeId}`, {
    method: 'DELETE',
  }, {
    400: 'Only non-start chapters without branches can be deleted.',
    404: 'Chapter or story not found.',
  })
}

/** Connects two existing chapters with a choice. */
export function createEdge(storyId, { fromNodeId, toNodeId, label }) {
  return request(`/api/stories/${storyId}/edges`, {
    method: 'POST',
    body: JSON.stringify({ fromNodeId, toNodeId, label }),
  }, {
    400: 'Choose two different chapters in this story.',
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
