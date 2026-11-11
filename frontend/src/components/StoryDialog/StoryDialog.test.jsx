import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../../auth/context'
import StoryDialog from './StoryDialog'

const story = { id: 3, title: 'Tale', description: 'About', status: 'DRAFT', role: 'owner' }
const availableTags = [
  { id: 1, name: 'fantasy' },
  { id: 2, name: 'horror' },
  { id: 3, name: 'mystery' },
]

// Stubs fetch so the tag list answers with availableTags and every other request is answered by
// reply(url, options), which returns { ok, status, body }. Returns the mock to inspect the calls.
function stubFetch(reply) {
  const fetchMock = vi.fn((url, options = {}) => {
    if (url === '/api/tags') {
      return Promise.resolve({ ok: true, json: async () => availableTags })
    }
    const { ok = true, status = 200, body } = reply(url, options)
    return Promise.resolve({ ok, status, json: async () => body })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Requests that are not the tag list
function writeCalls(fetchMock) {
  return fetchMock.mock.calls.filter(([url]) => url !== '/api/tags')
}

// Opens the tag picker and picks the named tag
async function pickTag(name) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /tags/i }))
  fireEvent.click(await screen.findByRole('option', { name }))
}

// Renders the dialog for a logged-in user. No story means create mode.
function renderDialog(props = {}) {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  render(
    <AuthContext.Provider value={{ user: { id: 7, username: 'alice' }, setUser: vi.fn() }}>
      <StoryDialog open onClose={onClose} onSaved={onSaved} {...props} />
    </AuthContext.Provider>,
  )
  return { onClose, onSaved }
}

describe('StoryDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('creating a story', () => {
    it('shows empty fields and the visibility choice, not the status', () => {
      renderDialog()

      expect(screen.getByRole('heading', { name: 'Create Story' })).toBeInTheDocument()
      expect(screen.getByLabelText(/title/i)).toBeRequired()
      expect(screen.getByLabelText(/title/i)).toHaveValue('')
      expect(screen.getByRole('combobox', { name: /visibility/i })).toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: /status/i })).not.toBeInTheDocument()
    })

    it('posts the story, then reports it and closes', async () => {
      const created = { id: 3, title: 'Tale', status: 'DRAFT', role: 'owner' }
      const fetchMock = stubFetch(() => ({ body: created }))
      const { onClose, onSaved } = renderDialog()

      fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Tale' } })
      fireEvent.change(screen.getByLabelText(/description/i), { target: { value: 'About' } })
      fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created))
      expect(onClose).toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tale', description: 'About', visibility: 'PRIVATE' }),
      })
    })

    it('shows an error and stays open when the server rejects the story', async () => {
      stubFetch(() => ({ ok: false, status: 400 }))
      const { onClose, onSaved } = renderDialog()

      fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Tale' } })
      fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

      expect(await screen.findByRole('alert')).toHaveTextContent(/title/i)
      expect(onSaved).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe('editing a story', () => {
    it('starts with the story current values and shows the status, not the visibility', () => {
      renderDialog({ story })

      expect(screen.getByRole('heading', { name: 'Edit Story' })).toBeInTheDocument()
      expect(screen.getByLabelText(/title/i)).toHaveValue('Tale')
      expect(screen.getByLabelText(/description/i)).toHaveValue('About')
      expect(screen.getByRole('combobox', { name: /status/i })).toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: /visibility/i })).not.toBeInTheDocument()
    })

    it('saves the changes, reports the story and closes', async () => {
      const updated = { ...story, title: 'Renamed' }
      const fetchMock = stubFetch(() => ({ body: updated }))
      const { onClose, onSaved } = renderDialog({ story })

      fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Renamed' } })
      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated))
      expect(onClose).toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories/3', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Renamed', description: 'About', status: 'DRAFT' }),
      })
    })

    it('shows an error and stays open when the server rejects the change', async () => {
      stubFetch(() => ({ ok: false, status: 403 }))
      const { onClose, onSaved } = renderDialog({ story })

      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      expect(await screen.findByRole('alert')).toHaveTextContent(/permission/i)
      expect(onSaved).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  it('closes without saving when cancelled', () => {
    const fetchMock = stubFetch(() => ({ body: {} }))
    const { onClose } = renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    expect(onClose).toHaveBeenCalled()
    expect(writeCalls(fetchMock)).toHaveLength(0)
  })

  describe('choosing tags', () => {
    it('shows the available tags and lets several be selected and deselected', async () => {
      stubFetch(() => ({ body: {} }))
      renderDialog({ story })

      await pickTag('fantasy')
      await pickTag('horror')
      const picker = screen.getByRole('combobox', { name: /tags/i }).closest('.MuiAutocomplete-root')
      expect(within(picker).getByText('fantasy')).toBeInTheDocument()
      expect(within(picker).getByText('horror')).toBeInTheDocument()

      fireEvent.click(within(picker).getByText('fantasy').closest('.MuiChip-root').querySelector('svg'))
      expect(within(picker).queryByText('fantasy')).not.toBeInTheDocument()
      expect(within(picker).getByText('horror')).toBeInTheDocument()
    })

    it('starts with the story tags selected', async () => {
      stubFetch(() => ({ body: {} }))
      renderDialog({ story: { ...story, tags: ['mystery'] } })

      expect(await screen.findByText('mystery')).toBeInTheDocument()
    })

    it('saves the chosen tags after the story and reports the tagged story', async () => {
      const tagged = { ...story, tags: ['fantasy'] }
      const fetchMock = stubFetch((url) => ({ body: url.endsWith('/tags') ? tagged : story }))
      const { onClose, onSaved } = renderDialog({ story })

      await pickTag('fantasy')
      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(tagged))
      expect(onClose).toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories/3/tags', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: ['fantasy'] }),
      })
    })

    it('does not resend tags that did not change', async () => {
      const fetchMock = stubFetch(() => ({ body: { ...story, tags: ['mystery'] } }))
      renderDialog({ story: { ...story, tags: ['mystery'] } })

      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      await waitFor(() => expect(writeCalls(fetchMock)).toHaveLength(1))
      expect(writeCalls(fetchMock)[0][0]).toBe('/api/users/7/stories/3')
    })

    it('can tag a new story as it is created', async () => {
      const created = { id: 9, title: 'Tale', role: 'owner', tags: [] }
      const tagged = { ...created, tags: ['horror'] }
      const fetchMock = stubFetch((url) => ({ body: url.endsWith('/tags') ? tagged : created }))
      const { onSaved } = renderDialog()

      fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Tale' } })
      await pickTag('horror')
      fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(tagged))
      expect(fetchMock).toHaveBeenCalledWith('/api/users/7/stories/9/tags', expect.objectContaining({
        body: JSON.stringify({ tags: ['horror'] }),
      }))
    })

    it('shows an error and stays open when the tags cannot be saved, and retries only the tags', async () => {
      let tagAttempts = 0
      const created = { id: 9, title: 'Tale', role: 'owner', tags: [] }
      const fetchMock = stubFetch((url) => {
        if (url.endsWith('/tags')) {
          tagAttempts += 1
          return tagAttempts === 1 ? { ok: false, status: 500 } : { body: { ...created, tags: ['horror'] } }
        }
        return { body: created }
      })
      const { onClose, onSaved } = renderDialog()

      fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Tale' } })
      await pickTag('horror')
      fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: /^create$/i }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...created, tags: ['horror'] }))
      expect(writeCalls(fetchMock).filter(([url]) => url === '/api/users/7/stories')).toHaveLength(1)
    })

    it('hides the picker from a viewer', () => {
      const fetchMock = stubFetch(() => ({ body: {} }))
      renderDialog({ story: { ...story, role: 'viewer' } })

      expect(screen.queryByRole('combobox', { name: /tags/i })).not.toBeInTheDocument()
      expect(fetchMock).not.toHaveBeenCalledWith('/api/tags', expect.anything())
    })

    it('shows the editor the picker', () => {
      stubFetch(() => ({ body: {} }))
      renderDialog({ story: { ...story, role: 'editor' } })

      expect(screen.getByRole('combobox', { name: /tags/i })).toBeInTheDocument()
    })
  })
})
