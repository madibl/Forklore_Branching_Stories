import AddLinkIcon from '@mui/icons-material/AddLink'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { useId, useMemo } from 'react'

import { layoutStoryEdges, layoutStoryGraph } from './layoutStoryGraph'
import './StoryGraph.css'

/**
 * Draws a story's chapters and the choices between them.
 * This component does not load data. The page passes chapters in and decides what a click does,
 * so the same graph can fill a page or sit beside the editor.
 *
 * @param nodes chapters to draw. Only the title is shown; the chapter text stays in the editor.
 * @param edges choices between chapters. A blank label is omitted.
 * @param layout "full" on the story page, "compact" beside the editor
 * @param selectedNodeId chapter whose card is highlighted, or null
 * @param onSelectNode called with the id of the clicked chapter
 * @param onAddBranch called with the id of the chapter the new one should branch from.
 *   That id is never null: the opening chapter is created by the page, not by this button.
 * @param onDeleteNode called with the id of an eligible leaf chapter to delete
 * @param onConnectNode called with the id of the source chapter for an existing-node connection
 */
function StoryGraph({
  nodes,
  edges,
  layout = 'full',
  selectedNodeId,
  onSelectNode,
  onAddBranch,
  onDeleteNode,
  onConnectNode,
}) {
  // useId can contain ":", which is not valid inside an SVG url(#id) reference.
  const markerId = useId().replace(/:/g, '')
  // Placing the pills is the slow part, so only redo it when the graph itself changes.
  const { positions, width, height, nodeWidth, nodeHeight, drawnEdges } = useMemo(() => {
    const graph = layoutStoryGraph(nodes, edges, layout)
    return { ...graph, drawnEdges: layoutStoryEdges(edges, graph.positions, graph) }
  }, [nodes, edges, layout])
  // Chapters named as a destination already have an incoming choice, so they are not the start.
  const childIds = new Set(edges.map((edge) => edge.toNodeId))
  const parentIds = new Set(edges.map((edge) => edge.fromNodeId))

  return (
    <div
      className={layout === 'compact' ? 'story-graph story-graph-compact' : 'story-graph'}
      style={{
        width,
        height,
        '--node-width': `${nodeWidth}px`,
        '--node-height': `${nodeHeight}px`,
      }}
    >
      <svg className="story-graph-edges" width={width} height={height}>
        <defs>
          <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" className="story-graph-arrow-head" />
          </marker>
        </defs>
        {drawnEdges.map(({ edge, path }) => (
          <path key={edge.id} d={path} className="story-graph-arrow" markerEnd={`url(#${markerId})`} />
        ))}
      </svg>
      {nodes.map((node) => {
        const position = positions.get(node.id)
        if (!position) {
          return null
        }
        const isStart = !childIds.has(node.id)
        const isLeaf = !parentIds.has(node.id)
        const isSelected = node.id === selectedNodeId
        return (
          <article
            key={node.id}
            className={isSelected ? 'story-graph-node story-graph-node-selected' : 'story-graph-node'}
            style={{ left: position.x, top: position.y }}
          >
            <button type="button" className="story-graph-node-body" onClick={() => onSelectNode(node.id)}>
              {isStart && <span className="story-graph-start">Start</span>}
              <span>{node.title}</span>
            </button>
            <div className="story-graph-node-tools">
              <Tooltip title="Connect to an existing chapter" enterTouchDelay={0}>
                <IconButton
                  type="button"
                  className="story-graph-connect"
                  aria-label={`Connect from ${node.title}`}
                  onClick={() => onConnectNode(node.id)}
                  size="small"
                >
                  <AddLinkIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              {!isStart && isLeaf && (
                <Tooltip title="Delete leaf chapter" enterTouchDelay={0}>
                  <IconButton
                    type="button"
                    className="story-graph-delete"
                    aria-label={`Delete chapter ${node.title}`}
                    onClick={() => onDeleteNode(node.id)}
                    size="small"
                  >
                    <DeleteOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </div>
            <button
              type="button"
              className="story-graph-add"
              aria-label={`Add branch from ${node.title}`}
              title="Add branch"
              onClick={() => onAddBranch(node.id)}
            >
              +
            </button>
          </article>
        )
      })}
      {/* Above the cards, so a pill that has to touch one is still readable. */}
      <svg className="story-graph-labels" width={width} height={height}>
        {drawnEdges.map(({ edge, label }) => label && (
          <g key={edge.id} className="story-graph-label">
            {label.text !== label.fullText && <title>{label.fullText}</title>}
            <rect
              x={label.x - label.width / 2}
              y={label.y - label.height / 2}
              width={label.width}
              height={label.height}
              rx={label.height / 2}
            />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central">
              {label.text}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export default StoryGraph
