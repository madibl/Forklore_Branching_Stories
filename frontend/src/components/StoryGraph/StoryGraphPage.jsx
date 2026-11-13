import { Box, Button, Container, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'

import CollaboratorsDialog from '../Collaborators/CollaboratorsDialog'
import { useCollaborators } from '../Collaborators/useCollaborators'
import logo from '../../assets/logo.png'
import { useAuth } from '../../auth/useAuth'
import NodeEditorPanel from '../NodeEditor/NodeEditorPanel'
import UnsavedChangesDialog from '../NodeEditor/UnsavedChangesDialog'
import { useNodeEditor } from '../NodeEditor/useNodeEditor'
import UserMenu from '../UserMenu/UserMenu'
import '../Home/Home.css'
import AddNodeDialog from './AddNodeDialog'
import ConnectNodeDialog from './ConnectNodeDialog'
import GraphPanel from './GraphPanel'
import PanelDivider from './PanelDivider'
import { findIncomingEdges } from './layoutStoryGraph'
import { useStory } from './useStory'
import { useStoryGraph } from './useStoryGraph'
import './StoryGraph.css'

const PAGE_HELP = 'Write a chapter on the left, or pick another one from the graph. The start chapter '
  + 'cannot be deleted; only leaf chapters can be deleted. Existing connections can only '
  + 'target chapters that already have an incoming choice.'

const COLLAPSED_STORAGE_KEY = 'story-collapsed-panel'

/** The panel collapsed last time: "editor", "graph" or null. Storage can be unavailable. */
function readCollapsed() {
  try {
    const value = localStorage.getItem(COLLAPSED_STORAGE_KEY)
    return value === 'editor' || value === 'graph' ? value : null
  } catch {
    return null
  }
}

const CANNOT_SAVE_MESSAGE =
  'Give the chapter a title and keep the text within the size limit to save it, or discard the changes.'

/**
 * Story page with a chapter editor and a connected graph. The selected chapter is stored in the
 * `node` query parameter; dirty edits are guarded before changing chapters, navigating away, or
 * deleting the open chapter.
 */
function StoryGraphPage() {
  const { storyId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const { story, error: storyError, isLoading: isStoryLoading } = useStory(storyId)
  const {
    nodes,
    edges,
    error: graphError,
    isLoading: isGraphLoading,
    addChapter,
    removeChapter,
    connectChapters,
    updateChapter,
    updateChoice,
  } = useStoryGraph(storyId)

  const [branchFromNodeId, setBranchFromNodeId] = useState(null)
  const [isOpeningFormOpen, setIsOpeningFormOpen] = useState(false)
  const [deletingNode, setDeletingNode] = useState(null)
  const [connectingFromNode, setConnectingFromNode] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [collapsed, setCollapsedState] = useState(readCollapsed)
  // Pending action: { nodeId }, { path }, or { deleteNodeId }.
  const [pending, setPending] = useState(null)

  const [isCollaboratorsOpen, setIsCollaboratorsOpen] = useState(false)
  const access = useCollaborators(storyId, Boolean(user))
  const { canEdit } = access

  const isLoading = isGraphLoading || isStoryLoading
  const activeNodeId = findActiveNodeId(searchParams.get('node'), story, nodes, edges)
  const incomingEdges = useMemo(
    () => (isLoading ? undefined : findIncomingEdges(activeNodeId, edges)),
    [activeNodeId, edges, isLoading],
  )
  const chapterTitles = useMemo(
    () => Object.fromEntries(nodes.map((node) => [node.id, node.title])),
    [nodes],
  )
  const editor = useNodeEditor(storyId, isLoading ? null : activeNodeId, incomingEdges, {
    onNodeSaved: updateChapter,
    onEdgeSaved: updateChoice,
    actorId: user?.id,
  })
  const { isDirty, isValid, discard, save, isSaving, saveError } = editor

  const title = story?.title || state?.title || 'Story'
  const pageError = storyError || graphError
  const incomingNodeIds = new Set(edges.map((edge) => edge.toNodeId))
  const connectionCandidates = connectingFromNode
    ? nodes.filter((node) => (
        node.id !== connectingFromNode.id
        && incomingNodeIds.has(node.id)
        && !edges.some(
          (edge) => edge.fromNodeId === connectingFromNode.id && edge.toNodeId === node.id,
        )
      ))
    : []

  // The browser's own prompt is the only protection when the tab is closed or reloaded.
  useEffect(() => {
    if (!isDirty) {
      return undefined
    }
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  const setCollapsed = useCallback((panel) => {
    setCollapsedState(panel)
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, panel ?? '')
    } catch {
      // The choice just is not remembered next time.
    }
  }, [])

  const openNode = useCallback((nodeId) => {
    setSearchParams({ node: String(nodeId) })
    setCollapsed(collapsed === 'editor' ? null : collapsed)
  }, [collapsed, setCollapsed, setSearchParams])

  const selectNode = useCallback((nodeId) => {
    if (nodeId === activeNodeId) {
      return
    }
    if (isDirty) {
      setPending({ nodeId })
    } else {
      openNode(nodeId)
    }
  }, [activeNodeId, isDirty, openNode])

  const guardLink = (path) => (event) => {
    if (isDirty) {
      event.preventDefault()
      setPending({ path })
    }
  }

  const deleteChapter = async (nodeId) => {
    const remaining = nodes.filter((node) => node.id !== nodeId)
    setIsDeleting(true)
    try {
      await removeChapter(nodeId)
      setDeletingNode(null)
      setDeleteError('')
      if (nodeId === activeNodeId && remaining.length > 0) {
        const remainingEdges = edges.filter(
          (edge) => edge.fromNodeId !== nodeId && edge.toNodeId !== nodeId,
        )
        const fallbackId = findActiveNodeId(null, story, remaining, remainingEdges)
        if (fallbackId != null) {
          openNode(fallbackId)
        }
      }
    } catch (requestError) {
      setDeletingNode(nodes.find((node) => node.id === nodeId) ?? null)
      setDeleteError(
        requestError instanceof Error ? requestError.message : 'Unable to delete the chapter.',
      )
    } finally {
      setIsDeleting(false)
    }
  }

  const continuePending = async () => {
    if (pending == null) {
      return
    }
    const action = pending
    setPending(null)
    if (action.path != null) {
      navigate(action.path)
    } else if (action.deleteNodeId != null) {
      await deleteChapter(action.deleteNodeId)
    } else {
      openNode(action.nodeId)
    }
  }

  const handleSaveAndContinue = async () => {
    if (await save()) {
      await continuePending()
    }
  }

  const handleDiscardAndContinue = async () => {
    discard()
    await continuePending()
  }

  const handleAddChapter = async (details) => {
    const created = await addChapter(details)
    selectNode(created.node.id)
    return created
  }

  const requestDelete = (nodeId) => {
    const node = nodes.find((chapter) => chapter.id === nodeId)
    if (!node) {
      return
    }
    setDeleteError('')
    setDeletingNode(node)
  }

  const confirmDelete = async () => {
    if (!deletingNode) {
      return
    }
    const nodeId = deletingNode.id
    setDeleteError('')
    if (nodeId === activeNodeId && isDirty) {
      setDeletingNode(null)
      setPending({ deleteNodeId: nodeId })
      return
    }
    await deleteChapter(nodeId)
  }



  return (
    <Container maxWidth={false} className="home story-page">
      <Box className="home-banner">
        <Box className="home-banner-text">
          <RouterLink to="/" aria-label="Back to stories" onClick={guardLink('/')}>
            <img src={logo} alt="" className="home-logo-small" />
          </RouterLink>
          <Box>
            <Typography variant="h4" component="h1" className="home-welcome">
              {title}
            </Typography>
            <Typography className="home-subtitle" title={PAGE_HELP}>
              {PAGE_HELP}
            </Typography>
          </Box>
        </Box>
        <Box className="home-banner-actions">
          <Button component={RouterLink} to="/" className="home-create" onClick={guardLink('/')}>
            Your stories
          </Button>
          {user && (
            <Button className="home-create" onClick={() => setIsCollaboratorsOpen(true)}>
              Collaborators
            </Button>
          )}
          {user ? <UserMenu /> : (
            <Button component={RouterLink} to="/login" variant="contained" onClick={guardLink('/login')}>
              Log in
            </Button>
          )}
        </Box>
      </Box>

      <Box className="story-graph-stage">
        {isLoading && <p>Loading chapters...</p>}
        {pageError && <p role="alert">{pageError}</p>}
        {!isLoading && !pageError && nodes.length === 0 && canEdit && (
          <Button variant="contained" onClick={() => setIsOpeningFormOpen(true)}>
            Add opening chapter
          </Button>
        )}
      </Box>

      {!isLoading && !pageError && nodes.length > 0 && (
        <Box className={collapsed ? `story-workspace story-workspace-${collapsed}-collapsed` : 'story-workspace'}>
          <Box className="story-editor-column" hidden={collapsed === 'editor'}>
            <NodeEditorPanel 
              nodeId={activeNodeId} 
              editor={editor} 
              chapterTitles={chapterTitles} 
              readOnly={!canEdit} 
            />
          </Box>
          <PanelDivider
            collapsed={collapsed}
            onCollapse={setCollapsed}
            onExpand={() => setCollapsed(null)}
          />
          <GraphPanel
            hidden={collapsed === 'graph'}
            readOnly={!canEdit}
            nodes={nodes}
            edges={edges}
            selectedNodeId={activeNodeId}
            onSelectNode={selectNode}
            onAddBranch={setBranchFromNodeId}
            onDeleteNode={requestDelete}
            onConnectNode={(nodeId) => {
              const source = nodes.find((node) => node.id === nodeId)
              if (source) {
                setConnectingFromNode(source)
              }
            }}
          />
        </Box>
      )}
      <AddNodeDialog
        open={isOpeningFormOpen}
        fromNodeId={null}
        onClose={() => setIsOpeningFormOpen(false)}
        onSubmit={handleAddChapter}
      />
      <AddNodeDialog
        open={branchFromNodeId != null}
        fromNodeId={branchFromNodeId}
        onClose={() => setBranchFromNodeId(null)}
        onSubmit={handleAddChapter}
      />
      <ConnectNodeDialog
        key={`connect-${connectingFromNode?.id ?? 'closed'}`}
        sourceNode={connectingFromNode}
        candidates={connectionCandidates}
        onClose={() => setConnectingFromNode(null)}
        onSubmit={connectChapters}
      />
      <UnsavedChangesDialog
        open={pending != null}
        isSaving={isSaving}
        error={saveError || (isValid ? '' : CANNOT_SAVE_MESSAGE)}
        canSave={isValid}
        onSave={handleSaveAndContinue}
        onDiscard={handleDiscardAndContinue}
        onCancel={() => setPending(null)}
      />
      <Dialog
        open={Boolean(deletingNode)}
        onClose={() => {
          if (!isDeleting) {
            setDeletingNode(null)
            setDeleteError('')
          }
        }}
      >
        <DialogTitle>Delete chapter?</DialogTitle>
        <DialogContent>
          <Typography>
            Delete “{deletingNode?.title}”? This also removes every choice leading to this leaf
            chapter. Chapters with children and the start chapter cannot be deleted.
          </Typography>
          {deleteError && <p role="alert">{deleteError}</p>}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setDeletingNode(null)
              setDeleteError('')
            }}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button onClick={confirmDelete} color="error" disabled={isDeleting}>
            {isDeleting ? 'Deleting...' : 'Delete chapter'}
          </Button>
        </DialogActions>
      </Dialog>
      <CollaboratorsDialog
        open={isCollaboratorsOpen}
        access={access}
        onClose={() => setIsCollaboratorsOpen(false)}
        onLeft={() => navigate('/')}
      />
    </Container>
  )
}

/**
 * The chapter to show: the one named in the URL if it is in this story, otherwise the story's
 * opening chapter. Without a recorded opening chapter, the first chapter nothing leads to is used.
 */
function findActiveNodeId(nodeParam, story, nodes, edges) {
  const requested = Number(nodeParam)
  if (nodeParam != null && nodes.some((node) => node.id === requested)) {
    return requested
  }
  if (story?.startNodeId != null && nodes.some((node) => node.id === story.startNodeId)) {
    return story.startNodeId
  }
  const opening = nodes.find((node) => !edges.some((edge) => edge.toNodeId === node.id))
  return opening?.id ?? nodes[0]?.id ?? null
}

export default StoryGraphPage
