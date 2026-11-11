import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'

/**
 * Stand-in for the story viewer, which is still being built. Shows a popup saying so. Replace this
 * with the real viewer, which should open the story whose card was clicked.
 *
 * @param story the story whose card was clicked, or null when nothing is open
 * @param onClose called when the popup is dismissed
 */
function StoryViewerPlaceholder({ story, onClose }) {
  return (
    <Dialog open={story != null} onClose={onClose}>
      <DialogTitle>{story?.title}</DialogTitle>
      <DialogContent>
        <Typography>Story viewer coming soon</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

export default StoryViewerPlaceholder
