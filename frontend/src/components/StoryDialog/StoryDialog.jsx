import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from '@mui/material'
import { useState } from 'react'

import { useAuth } from '../../auth/useAuth'
import { createStory, setStoryTags, updateStory } from '../../services/api'
import TagPicker from '../TagPicker/TagPicker'
import './StoryDialog.css'

// Longest title the server accepts
const MAX_TITLE_LENGTH = 1000

// True if both lists hold the same tag names, whatever their order
function hasSameTags(first, second) {
  return first.length === second.length && first.every((name) => second.includes(name))
}

/**
 * Dialog with a form for creating a story or editing an existing one.
 *
 * With no story it creates one (title, description, visibility, tags). With a story it edits it
 * (title, description, status, tags), starting from the story's current values. The tag picker is
 * only shown to the story's owner and editors. If saving the tags fails after the story itself was
 * saved, the error is shown and Save tries again with only the tags. The form only reads the
 * story when it first mounts, so the parent should mount it only while it is open and give it a
 * key that changes with the story. Calls onSaved with the saved story, then onClose.
 *
 * @param open whether the dialog is visible
 * @param story the story to edit, or null to create a new one
 * @param onClose called when the dialog is dismissed or after a successful save
 * @param onSaved called with the story the server returned
 */
function StoryDialog({ open, story = null, onClose, onSaved }) {
  const isEditing = story != null
  const [title, setTitle] = useState(story?.title ?? '')
  const [description, setDescription] = useState(story?.description ?? '')
  const [visibility, setVisibility] = useState('PRIVATE')
  const [status, setStatus] = useState(story?.status ?? 'DRAFT')
  const [selectedTags, setSelectedTags] = useState(story?.tags ?? [])
  // Set when a new story was created but its tags could not be saved, so a retry does not create
  // the story a second time
  const [createdStory, setCreatedStory] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const { user } = useAuth()
  // Only the owner and editors may change a story's tags; whoever creates a story owns it
  const canEditTags = !isEditing || ['owner', 'editor'].includes(story.role)

  // Puts the form back to where it started: empty when creating, the story's values when editing
  const resetForm = () => {
    setTitle(story?.title ?? '')
    setDescription(story?.description ?? '')
    setVisibility('PRIVATE')
    setStatus(story?.status ?? 'DRAFT')
    setSelectedTags(story?.tags ?? [])
    setCreatedStory(null)
    setError('')
  }

  // Closes the dialog and clears the form, unless a request is still in flight
  const handleClose = () => {
    if (isSubmitting) {
      return
    }
    // A story that was created but whose tags failed is still a new story, so tell the parent
    if (createdStory) {
      onSaved(createdStory)
    }
    resetForm()
    onClose()
  }

  // Creates or updates the story, tells the parent about the result and closes, or shows the
  // error if the request failed
  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      let saved = createdStory
      if (!saved) {
        saved = isEditing
          ? await updateStory(user.id, story.id, { title, description, status })
          : await createStory(user.id, { title, description, visibility })
        if (!isEditing) {
          setCreatedStory(saved)
        }
      }
      if (canEditTags && !hasSameTags(saved.tags ?? [], selectedTags)) {
        saved = await setStoryTags(user.id, saved.id, selectedTags)
      }
      resetForm()
      onSaved(saved)
      onClose()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save the story. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit}>
        <DialogTitle>{isEditing ? 'Edit Story' : 'Create Story'}</DialogTitle>
        <DialogContent className="story-dialog-fields">
          <TextField
            required
            autoFocus
            id="story-title"
            label="Title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={isSubmitting}
            slotProps={{ htmlInput: { maxLength: MAX_TITLE_LENGTH } }}
          />
          <TextField
            id="story-description"
            label="Description"
            multiline
            minRows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={isSubmitting}
          />
          {isEditing ? (
            <TextField
              select
              id="story-status"
              label="Status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              disabled={isSubmitting}
            >
              <MenuItem value="DRAFT">Draft</MenuItem>
              <MenuItem value="PUBLISHED">Published</MenuItem>
              <MenuItem value="ARCHIVED">Archived</MenuItem>
            </TextField>
          ) : (
            <TextField
              select
              id="story-visibility"
              label="Visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              disabled={isSubmitting}
            >
              <MenuItem value="PRIVATE">Private</MenuItem>
              <MenuItem value="PUBLIC">Public</MenuItem>
              <MenuItem value="UNLISTED">Unlisted</MenuItem>
            </TextField>
          )}
          {canEditTags && (
            <TagPicker value={selectedTags} onChange={setSelectedTags} disabled={isSubmitting} />
          )}
          {error && <p role="alert">{error}</p>}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save' : 'Create'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default StoryDialog