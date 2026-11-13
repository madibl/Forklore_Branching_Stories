import { Alert, Box, Button, CircularProgress, Container, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { useAuth } from '../../auth/useAuth'
import AppHeader from '../AppHeader/AppHeader'
import StoryCard from '../StoryCard/StoryCard'
import TagFilter from '../TagFilter/TagFilter'
import { useDebouncedValue } from './useDebouncedValue'
import StoryViewerPlaceholder from './StoryViewerPlaceholder'
import { useDiscovery } from './useDiscovery'
import '../Home/Home.css'

// How long the search text must stay unchanged before the stories are searched
const SEARCH_DELAY_MS = 300

/**
 * Discovery page, the landing page after login. Lists public, published stories newest first as
 * cards that, for now, open a "story viewer coming soon" popup, loading more with a "Load more" button, and shows loading, empty and
 * error states. The search bar searches titles and descriptions as the user types, after a short
 * pause, and works together with the tag filter. Both are kept in the URL (?q=dragon&tags=a), so
 * a filtered view can be shared or refreshed.
 */
function Discovery() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedTags = searchParams.getAll('tags')
  const query = searchParams.get('q') ?? ''
  // What is in the search box right now, which runs ahead of the URL while the user is typing
  const [searchText, setSearchText] = useState(query)
  const debouncedSearchText = useDebouncedValue(searchText, SEARCH_DELAY_MS)
  // The story whose card was clicked; the real story viewer is not built yet
  const [openedStory, setOpenedStory] = useState(null)
  const { stories, hasMore, isLoading, error, loadMore } = useDiscovery({
    query,
    tags: selectedTags,
  })

  // Once typing pauses, puts the search text in the URL, keeping the selected tags
  useEffect(() => {
    const text = debouncedSearchText.trim()
    if (text === query) {
      return
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (text) {
        next.set('q', text)
      } else {
        next.delete('q')
      }
      return next
    }, { replace: true })
    // Only a change in what the user typed should update the URL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchText])

  // Puts the chosen tags in the URL, keeping any other search options that are there
  const handleTagsChange = (tags) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('tags')
      tags.forEach((tag) => next.append('tags', tag))
      return next
    })
  }

  return (
    <Container maxWidth={false} className="home">
      <AppHeader
        title={`Welcome ${user.username}`}
        subtitle="Find a story to read, or head to My stories to write your own."
      />

      <Box className="home-section-header">
        <Typography variant="h5" component="h2" className="home-section-title">
          Discover stories
        </Typography>
      </Box>

      <TextField
        type="search"
        label="Search stories"
        placeholder="Search by title or description"
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
        fullWidth
        className="discovery-search"
      />

      <TagFilter selectedTags={selectedTags} onChange={handleTagsChange} />

      {error && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={loadMore}>Try again</Button>}
        >
          {error}
        </Alert>
      )}

      {!isLoading && !error && stories.length === 0 && (
        <Box className="home-empty">
          <Typography variant="h6" gutterBottom>
            {query || selectedTags.length > 0 ? 'No stories match your search' : 'No stories to discover yet'}
          </Typography>
          <Typography color="text.secondary">
            {query || selectedTags.length > 0
              ? 'Try different words or remove a tag to see more stories.'
              : 'Public stories will show up here as soon as authors publish them.'}
          </Typography>
        </Box>
      )}

      <Box className="story-grid">
        {stories.map((story) => (
          <StoryCard key={story.id} story={story} onOpen={setOpenedStory} />
        ))}
      </Box>

      {isLoading && (
        <Box className="discovery-status">
          <CircularProgress aria-label="Loading stories" />
        </Box>
      )}

      {hasMore && !isLoading && (
        <Box className="discovery-status">
          <Button variant="outlined" onClick={loadMore}>
            Load more
          </Button>
        </Box>
      )}

      <StoryViewerPlaceholder story={openedStory} onClose={() => setOpenedStory(null)} />
    </Container>
  )
}

export default Discovery
