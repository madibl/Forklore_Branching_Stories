// THIS IS A COMMENT OVER 120 LINES. The CI/CD Pipeline will catch this style issue and fail the frontend linting. We should remove this line in order for it to pass. 
import { Box, Button, Card, CardActionArea, CardActions, CardContent, Chip, Container, Stack, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router'

import logo from '../../assets/logo.png'
import { useAuth } from '../../auth/useAuth'
import { getStories } from '../../services/api'
import StoryDialog from '../StoryDialog/StoryDialog'
import UserMenu from '../UserMenu/UserMenu'
import './Home.css'

// The header never fades below this, so the user icon stays easy to find
const MIN_HEADER_OPACITY = 0.3
// Number of pixels of scrolling over which the header fades out
const HEADER_FADE_DISTANCE = 300

/**
 * Home page. A logged-out visitor sees the logo, a short pitch and buttons to log in or create an
 * account. A logged-in user sees a welcome message, a "+ Create Story" button and cards for the
 * stories they own or collaborate on.
 */
function Home() {
  const { user } = useAuth()
  // Stories are stored with the id of the user they belong to, so a different user logging in
  // never sees the previous user's list while their own is loading
  const [loaded, setLoaded] = useState({ userId: null, stories: [], error: '' })
  // null = closed, { story: null } = creating, { story } = editing that story
  const [dialog, setDialog] = useState(null)
  // How visible the header banner is. It fades as the page scrolls down, and CSS brings it back
  // to full strength while the pointer is over it
  const [headerOpacity, setHeaderOpacity] = useState(1)

  // Fades the header banner as the user scrolls down, never below MIN_HEADER_OPACITY
  useEffect(() => {
    if (!user) {
      return
    }

    const handleScroll = () => {
      setHeaderOpacity(Math.max(MIN_HEADER_OPACITY, 1 - window.scrollY / HEADER_FADE_DISTANCE))
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [user])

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

  if (!user) {
    return (
      <Container maxWidth="sm" className="home-hero">
        <img src={logo} alt="ForkLore logo" className="home-logo" />
        <Typography variant="h3" component="h1" gutterBottom>
          Welcome to ForkLore
        </Typography>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Write branching stories, fork them, and let readers choose where the tale goes next.
        </Typography>
        <Stack direction="row" spacing={2} className="home-actions">
          <Button component={RouterLink} to="/login" variant="contained" size="large">
            Log in
          </Button>
          <Button component={RouterLink} to="/signup" variant="outlined" size="large">
            Create account
          </Button>
        </Stack>
      </Container>
    )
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
      {/* Header banner with the welcome message, the main action and the user menu. It stays at
          the top of the page and fades as the page scrolls. */}
      <Box className="home-banner" style={{ '--header-opacity': headerOpacity }}>
        <Box className="home-banner-text">
          <img src={logo} alt="ForkLore logo" className="home-logo-small" />
          <Box>
            <Typography variant="h4" component="h1" className="home-welcome">
              {`Welcome ${user.username}`}
            </Typography>
            <Typography className="home-subtitle">
              Pick up where you left off, or start a new tale.
            </Typography>
          </Box>
        </Box>
        <Box className="home-banner-actions">
          <Button variant="contained" size="large" className="home-create" onClick={() => setDialog({ story: null })}>
            + Create Story
          </Button>
          <UserMenu />
        </Box>
      </Box>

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
              </CardContent>
            </CardActionArea>
            {story.role !== 'viewer' && (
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

export default Home
