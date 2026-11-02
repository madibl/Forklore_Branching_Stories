import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import ConnectNodeDialog from './ConnectNodeDialog'

// Mock data for testing
const sourceNode = { id: 2, title: 'Tower' }
const candidates = [
  { id: 3, title: 'Cellar' },
  { id: 4, title: 'Garden' },
]

/**
 * Renders the ConnectNodeDialog component with the specified props for testing
 * @param {*} param0 source nodes, destination nodes, and submit function
 * @returns the onClose and onSubmit functions
 */
function renderDialog({
  source = sourceNode,
  destinations = candidates,
  onSubmit = vi.fn().mockResolvedValue(undefined),
} = {}) {
  const onClose = vi.fn()
  render(
    <ConnectNodeDialog
      sourceNode={source}
      candidates={destinations}
      onClose={onClose}
      onSubmit={onSubmit}
    />,
  )
  return { onClose, onSubmit }
}

/**
 * Tests for the ConnectNodeDialog component
 * Checks the passed in nodes are displayed. The submit works as expected. 
 * The failure and success works
 * as expected. 
 */
describe('ConnectNodeDialog', () => {
  it('shows the source and eligible destination chapters', async () => {
    renderDialog()

    expect(screen.getByRole('heading', { name: 'Connect existing chapters' })).toBeInTheDocument()
    expect(screen.getByText('From: Tower')).toBeInTheDocument()
    expect(screen.getByLabelText(/destination chapter/i)).toBeRequired()
    expect(screen.getByLabelText(/choice text/i)).toBeRequired()

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    expect(await screen.findByRole('option', { name: 'Cellar' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Garden' })).toBeInTheDocument()
  })

  it('submits the source, numeric destination id, and choice text, then closes', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const { onClose } = renderDialog({ onSubmit })

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Garden' }))
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Take the garden path' } })
    fireEvent.click(screen.getByRole('button', { name: /connect chapters/i }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      fromNodeId: 2,
      toNodeId: 4,
      label: 'Take the garden path',
    }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('disables destination, choice text, and submission when there are no eligible destinations', () => {
    renderDialog({ destinations: [] })

    expect(screen.getByText(/no eligible destination chapters/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/destination chapter/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/choice text/i)).toBeDisabled()
    expect(screen.getByRole('button', { name: /connect chapters/i })).toBeDisabled()
  })

  it('shows the failure and stays open when connecting fails', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Choose a different destination.'))
    const { onClose } = renderDialog({ onSubmit })

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Cellar' }))
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Return' } })
    fireEvent.click(screen.getByRole('button', { name: /connect chapters/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a different destination.')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Connect existing chapters' })).toBeInTheDocument()
  })

  it('cancels without submitting', () => {
    const { onClose, onSubmit } = renderDialog()
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    expect(onClose).toHaveBeenCalledOnce()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('prevents closing while a connection is being submitted', async () => {
    let finishSubmit
    const onSubmit = vi.fn(() => new Promise((resolve) => {
      finishSubmit = resolve
    }))
    const { onClose } = renderDialog({ onSubmit })

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /destination chapter/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'Cellar' }))
    fireEvent.change(screen.getByLabelText(/choice text/i), { target: { value: 'Return' } })
    fireEvent.click(screen.getByRole('button', { name: /connect chapters/i }))

    expect(await screen.findByRole('button', { name: /connecting/i })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: /destination chapter/i }))
      .toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByLabelText(/choice text/i)).toBeDisabled()

    const dialog = screen.getByRole('dialog', { name: /connect existing chapters/i })
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }))
    expect(onClose).not.toHaveBeenCalled()

    finishSubmit()
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
  })
})
