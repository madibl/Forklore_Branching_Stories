import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from '@mui/material'
import { useState } from 'react'

/**
 * Dialog for connecting two existing chapters in the story graph.
 * @param {*} param0 props - The component props.
 * @param {*} param0.sourceNode - The source chapter node.
 * @param {*} param0.candidates - The list of candidate destination chapter nodes.
 * @param {*} param0.onClose - Callback function to close the dialog.
 * @param {*} param0.onSubmit - Callback function to handle form submission.
 * @returns the rendered dialog component for connecting two existing chapters in the story graph.
 */
function ConnectNodeDialog({ sourceNode, candidates, onClose, onSubmit }) {
  // State for the destination node, choice label, submission status, and error message.
  const [toNodeId, setToNodeId] = useState('')
  const [label, setLabel] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  /*
   * Handles the closing of the dialog, ensuring it cannot be closed while a submission is in progress.
   */
  const handleClose = () => {
    if (!isSubmitting) {
      onClose()
    }
  }

  /*
   * Handles the form submission for connecting two chapters by calling the onSubmit prop with 
   * the selected destination node and choice label.
   */
  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await onSubmit({
        fromNodeId: sourceNode.id,
        toNodeId: Number(toNodeId),
        label,
      })
      onClose()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to connect chapters.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={Boolean(sourceNode)} onClose={handleClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit}>
        <DialogTitle>Connect existing chapters</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <p>From: {sourceNode?.title}</p>
          <p>
            Choose a different chapter that already has an incoming choice. This avoids creating
            a disconnected start or splitting the story graph.
          </p>
          {candidates.length > 0 ? (
            <TextField
              required
              select
              autoFocus
              id="connect-destination"
              label="Destination chapter"
              value={toNodeId}
              onChange={(event) => setToNodeId(event.target.value)}
              disabled={isSubmitting}
            >
              {
               // Render the list of candidate destination chapters
              }
              {candidates.map((node) => (
                <MenuItem key={node.id} value={node.id}>{node.title}</MenuItem>
              ))}
            </TextField>
          ) : (
            <p>No eligible destination chapters. A destination must already have an incoming choice.</p>
          )}
          <TextField
            required
            id="connect-label"
            label="Choice text"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            disabled={isSubmitting || candidates.length === 0}
          />
          {error && <p role="alert">{error}</p>}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={isSubmitting}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting || candidates.length === 0}
          >
            {isSubmitting ? 'Connecting...' : 'Connect chapters'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default ConnectNodeDialog
