import { Box } from '@mui/material'

import StoryGraph from './StoryGraph'
import './StoryGraph.css'

/**
 * Right-hand panel that holds the chapter graph. The page decides when it is collapsed; a
 * collapsed panel stays mounted, only hidden, so it keeps its scroll position.
 * It takes the same props as StoryGraph, without layout, plus hidden.
 */
function GraphPanel({
  hidden = false,
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  onAddBranch,
  onDeleteNode,
  onConnectNode,
}) {
  return (
    <Box component="aside" aria-label="Story graph" hidden={hidden} className="graph-panel">
      <Box className="graph-panel-body">
        <StoryGraph
          nodes={nodes}
          edges={edges}
          layout="compact"
          selectedNodeId={selectedNodeId}
          onSelectNode={onSelectNode}
          onAddBranch={onAddBranch}
          onDeleteNode={onDeleteNode}
          onConnectNode={onConnectNode}
        />
      </Box>
    </Box>
  )
}

export default GraphPanel
