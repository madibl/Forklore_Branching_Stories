import { Box, Card, CardActionArea, CardContent, Chip, Typography } from '@mui/material'

import '../Home/Home.css'

/**
 * Card for one public story on the discovery page. Shows the title, description, owner and tags,
 * and calls onOpen when clicked.
 *
 * @param story a story card from the server: id, title, description, ownerUsername and tags
 * @param onOpen called with the story when the card is clicked
 */
function StoryCard({ story, onOpen }) {
  return (
    <Card variant="outlined" className="story-card story-card-published">
      <CardActionArea onClick={() => onOpen(story)}>
        <CardContent className="story-card-content">
          <Typography variant="h6" component="h3" className="story-card-title">
            {story.title}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {`by ${story.ownerUsername}`}
          </Typography>
          <Typography color="text.secondary" className="story-card-description">
            {story.description || 'No description yet.'}
          </Typography>
          {story.tags?.length > 0 && (
            <Box className="story-card-tags">
              {story.tags.map((tag) => (
                <Chip key={tag} size="small" variant="outlined" label={tag} />
              ))}
            </Box>
          )}
        </CardContent>
      </CardActionArea>
    </Card>
  )
}

export default StoryCard
