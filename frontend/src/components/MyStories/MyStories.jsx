import { Box, Button, Card, CardActionArea, CardActions, CardContent, Chip, Container, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { Link as RouterLink, Navigate } from 'react-router'

import { useAuth } from '../../auth/useAuth'
import { getStories } from '../../services/api'
import AppHeader from '../AppHeader/AppHeader'
import StoryDialog from '../StoryDialog/StoryDialog'
import '../Home/Home.css'

/**
 * My stories page, reached from the header. Shows a "+ Create Story" button and cards for the
 * stories the logged-in user owns or collaborates on, and lets them create and edit stories.
 */
function MyStories() {
  const { user } = useAuth()
  // Stories are stored with the id of the user they belong to, so a different user logging in
  // never sees the previous user's list while their own is loading
  const [loaded, setLoaded] = useState({ userId: null, stories: [], error: '' })
  // null = closed, { story: null } = creating, { story } = editing that story
  const [dialog, setDialog] = useState(null)

  // Loads the user's stories whenever the logged-in user changes
  useEffect(() => {
    if (!user) {
      return
    }

    let ignore = false
    getStories(user.id)
      .then((loadedStories) => {
        if (!ignore) {
          setLoaded({ userId: user.id, stories: loadedStories, error: '' })
        }
      })
      .catch((requestError) => {
        if (!ignore) {
          setLoaded({
            userId: user.id,
            stories: [],
            error: requestError instanceof Error ? requestError.message : 'Unable to load stories.',
          })
        }
      })

    return () => {
      ignore = true
    }
  }, [user])

  // Only logged-in users have stories of their own; others (including right after logging out)
  // go to the home page
  if (!user) {
    return <Navigate to="/" replace />
  }

  const isCurrentUser = loaded.userId === user.id
  const stories = isCurrentUser ? loaded.stories : []
  const loadError = isCurrentUser ? loaded.error : ''
  const storyCountLabel = `${stories.length} ${stories.length === 1 ? 'story' : 'stories'}`

  // Called with the story the server returned after a create or an edit
  const handleSaved = (saved) => {
    const isKnown = stories.some((s) => s.id === saved.id)
    setLoaded({
      userId: user.id,
      stories: isKnown ? stories.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...stories],
      error: '',
    })
  }

  return (
    <Container maxWidth={false} className="home">
      <AppHeader
        title="My stories"
        subtitle="Pick up where you left off, or start a new tale."
      >
        <Button variant="contained" size="large" className="home-create" onClick={() => setDialog({ story: null })}>
          + Create Story
        </Button>
      </AppHeader>

      <Box className="home-section-header">
        <Typography variant="h5" component="h2" className="home-section-title">
          Your stories
        </Typography>
        {stories.length > 0 && <Chip size="small" label={storyCountLabel} />}
      </Box>

      {loadError && <p role="alert">{loadError}</p>}

      {!loadError && stories.length === 0 && (
        <Box className="home-empty">
          <Typography variant="h6" gutterBottom>
            No stories yet
          </Typography>
          <Typography color="text.secondary">
            Click "+ Create Story" to start your first one.
          </Typography>
        </Box>
      )}

      <Box className="story-grid">
        {stories.map((story) => (
          <Card key={story.id} variant="outlined" className={`story-card story-card-${story.status.toLowerCase()}`}>
            <CardActionArea
              component={RouterLink}
              to={`/stories/${story.id}`}
              state={{ title: story.title }}
            >
              <CardContent className="story-card-content">
                <Box className="story-card-top">
                  <Chip size="small" color="primary" label={story.role} />
                  <Typography variant="caption" className="story-card-status">
                    {story.status.toLowerCase()}
                  </Typography>
                </Box>
                <Typography variant="h6" component="h3" className="story-card-title">
                  {story.title}
                </Typography>
                <Typography color="text.secondary" className="story-card-description">
                  {story.description || 'No description yet.'}
                </Typography>
                <Chip size="small" variant="outlined" label={story.visibility.toLowerCase()} />
                {story.tags?.length > 0 && (
                  <Box className="story-card-tags">
                    {story.tags.map((tag) => (
                      <Chip key={tag} size="small" color="secondary" variant="outlined" label={tag} />
                    ))}
                  </Box>
                )}
              </CardContent>
            </CardActionArea>
            {['owner', 'editor'].includes(story.role) && (
              <CardActions>
                <Button
                  size="small"
                  aria-label={`Edit ${story.title}`}
                  onClick={() => setDialog({ story })}
                >
                  Edit
                </Button>
              </CardActions>
            )}
          </Card>
        ))}
      </Box>

      {dialog && (
        <StoryDialog
          key={dialog.story?.id ?? 'new'}
          open
          story={dialog.story}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
    </Container>
  )
}

export default MyStories
