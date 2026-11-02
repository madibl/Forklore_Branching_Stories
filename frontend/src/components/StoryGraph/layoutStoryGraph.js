/** Radius in pixels of the round add-branch button on a card's bottom edge. Matches StoryGraph.css. */
export const ADD_BUTTON_RADIUS = 14

/** Card sizes for the full-page graph and the smaller graph that will sit beside the editor. */
const LAYOUTS = {
  full: { nodeWidth: 220, nodeHeight: 128, gapX: 56, gapY: 104 },
  compact: { nodeWidth: 200, nodeHeight: 116, gapX: 28, gapY: 88 },
}

/**
 * Places each chapter below the chapter it branches from. Siblings are left to right in
 * displayOrder. A chapter with several parents is placed under the earliest parent, and every
 * arrow is still returned so it can be drawn.
 *
 * @param nodes chapters, each with an id
 * @param edges choices, each with fromNodeId, toNodeId, displayOrder, and id
 * @param layout "full" or "compact"; an unknown value uses the full card size
 * @returns positions keyed by chapter id, plus the canvas size and the card size
 */
export function layoutStoryGraph(nodes, edges, layout = 'full') {
  const metrics = LAYOUTS[layout] ?? LAYOUTS.full
  const { nodeWidth, nodeHeight, gapX, gapY } = metrics
  const unit = nodeWidth + gapX

  // The owner is the incoming choice with the smallest displayOrder. A self-loop is ignored.
  const ownerEdge = new Map()
  for (const node of nodes) {
    const incoming = edges
      .filter((edge) => edge.toNodeId === node.id && edge.fromNodeId !== node.id)
      .sort(byDisplayOrder)
    if (incoming.length > 0) {
      ownerEdge.set(node.id, incoming[0])
    }
  }

  const childrenOf = new Map()
  for (const [childId, edge] of ownerEdge) {
    const siblings = childrenOf.get(edge.fromNodeId) ?? []
    siblings.push({ id: childId, edge })
    childrenOf.set(edge.fromNodeId, siblings)
  }
  for (const siblings of childrenOf.values()) {
    siblings.sort((a, b) => byDisplayOrder(a.edge, b.edge))
  }

  const roots = nodes.filter((node) => !ownerEdge.has(node.id))
  // A cycle has no chapter without a parent. Start from the first chapter so placement still finishes.
  if (roots.length === 0 && nodes.length > 0) {
    roots.push(nodes[0])
  }

  const positions = new Map()
  const placed = new Set()

  const childIds = (id) => (childrenOf.get(id) ?? []).map((child) => child.id)

  /** How many card-widths this chapter's subtree needs. seen stops a cycle from looping. */
  function widthOf(id, seen) {
    if (seen.has(id)) {
      return 1
    }
    const next = new Set(seen)
    next.add(id)
    const kids = childIds(id).filter((childId) => !next.has(childId))
    if (kids.length === 0) {
      return 1
    }
    return kids.reduce((sum, childId) => sum + widthOf(childId, next), 0)
  }

  /** How many rows below the top this chapter sits. */
  function depthOf(id, seen = new Set()) {
    const owner = ownerEdge.get(id)
    if (!owner || seen.has(id)) {
      return 0
    }
    seen.add(id)
    return depthOf(owner.fromNodeId, seen) + 1
  }

  /**
   * Writes this chapter's position, then places its children left to right.
   * left is the subtree's left edge.
   */
  function place(id, left, seen) {
    if (seen.has(id) || positions.has(id)) {
      return
    }
    const kids = childIds(id).filter((childId) => !seen.has(childId))
    const subtree = Math.max(1, kids.reduce((sum, childId) => sum + widthOf(childId, seen), 0))
    const span = subtree * unit - gapX
    positions.set(id, {
      x: left + (span - nodeWidth) / 2,
      y: depthOf(id) * (nodeHeight + gapY),
    })
    seen.add(id)
    let cursor = left
    for (const childId of kids) {
      const childWidth = widthOf(childId, seen)
      place(childId, cursor, seen)
      cursor += childWidth * unit
    }
  }

  let cursor = 0
  for (const root of roots) {
    place(root.id, cursor, placed)
    cursor += widthOf(root.id, new Set()) * unit
  }
  // A chapter kept out of the tree by a cycle is placed to the right of the chapters already placed.
  for (const node of nodes) {
    if (!positions.has(node.id)) {
      place(node.id, cursor, placed)
      cursor += unit
    }
  }

  let width = nodeWidth
  let height = nodeHeight + ADD_BUTTON_RADIUS
  for (const position of positions.values()) {
    width = Math.max(width, position.x + nodeWidth)
    height = Math.max(height, position.y + nodeHeight + ADD_BUTTON_RADIUS)
  }

  return { positions, width, height, nodeWidth, nodeHeight }
}

/** Earlier displayOrder first. Equal orders keep the older choice, the smaller id, on the left. */
function byDisplayOrder(a, b) {
  return (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.id - b.id
}

/**
 * Every choice that leads into a chapter, in the order the layout ranks them: the first is the one
 * the chapter hangs under. Empty for the opening chapter. A loop back to the same chapter is ignored.
 */
export function findIncomingEdges(nodeId, edges) {
  return edges
    .filter((edge) => edge.toNodeId === nodeId && edge.fromNodeId !== nodeId)
    .sort(byDisplayOrder)
}

// ---- Arrows and their labels ----

const NORMALS = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }
const SIDES = Object.keys(NORMALS)

/**
 * Extra distance charged to any arrow that does not leave a card's bottom and enter the next
 * card's top. The story reads downward, so a sideways arrow is used only when it is much shorter
 * than the downward one, or when the downward one points the wrong way.
 */
const FLOW_PENALTY = 160

// The choice text sits on the arrow in a pill. Text is measured by character count, which is close
// enough for the 12px label font, and long text is cut so a pill never spans several cards.
export const MAX_LABEL_CHARS = 24
const CHAR_WIDTH = 6.6
const LABEL_PADDING = 10
export const LABEL_HEIGHT = 22
const LABEL_MARGIN = 4 // Clear space kept around a pill.

/** How far along an arrow a pill may sit, tried from the middle outward. */
const LABEL_POSITIONS = Array.from({ length: 21 }, (_, i) => i)
  .map((i) => 0.5 + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.04)

/**
 * How far a pill may sit above or below its arrow, tried from none outward. Between two cards in
 * the same row there is less room than a pill is wide, so the pill has to float in the gap above or
 * below the row instead.
 */
const LABEL_OFFSETS = [0, -20, 20, -40, 40, -60, 60, -80, 80]

/** The point on a card's side where an arrow attaches. The bottom is below the add button. */
function anchorPoint(rect, side) {
  const centerX = rect.x + rect.width / 2
  const centerY = rect.y + rect.height / 2
  if (side === 'top') {
    return [centerX, rect.y]
  }
  if (side === 'bottom') {
    return [centerX, rect.y + rect.height + ADD_BUTTON_RADIUS]
  }
  return side === 'left' ? [rect.x, centerY] : [rect.x + rect.width, centerY]
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1]

/**
 * Picks the side of each card that an arrow runs between: the closest pair of attachment points
 * where the arrow really leaves the first card towards the second and enters the second facing
 * the first. Falls back to bottom and top when the cards overlap and no side qualifies.
 */
function chooseAnchors(from, to) {
  let best = null
  for (const fromSide of SIDES) {
    for (const toSide of SIDES) {
      const start = anchorPoint(from, fromSide)
      const end = anchorPoint(to, toSide)
      const delta = [end[0] - start[0], end[1] - start[1]]
      const leaves = dot(NORMALS[fromSide], delta) > 0
      const enters = dot(NORMALS[toSide], [-delta[0], -delta[1]]) > 0
      if (leaves && enters) {
        const flows = fromSide === 'bottom' && toSide === 'top'
        const cost = Math.hypot(delta[0], delta[1]) + (flows ? 0 : FLOW_PENALTY)
        if (!best || cost < best.cost) {
          best = { fromSide, toSide, start, end, delta, cost }
        }
      }
    }
  }
  if (best) {
    return best
  }
  const start = anchorPoint(from, 'bottom')
  const end = anchorPoint(to, 'top')
  return { fromSide: 'bottom', toSide: 'top', start, end, delta: [end[0] - start[0], end[1] - start[1]] }
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

/** The point at t (0 to 1) along a cubic curve through four control points. */
function pointOnCurve([p0, p1, p2, p3], t) {
  const u = 1 - t
  const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return [0, 1].map((axis) => (
    weights[0] * p0[axis] + weights[1] * p1[axis] + weights[2] * p2[axis] + weights[3] * p3[axis]
  ))
}

/** Area shared by two rectangles given as { left, top, right, bottom }. */
function overlapArea(a, b) {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return width > 0 && height > 0 ? width * height : 0
}

/** How many times every pill is reconsidered once the others have been placed. */
const PLACEMENT_PASSES = 6

/**
 * Works out how to draw every choice: which sides of the two cards it joins, the curve between
 * them, and where its text pill goes.
 *
 * Arrows join the closest sides that make sense (see chooseAnchors), so a link back up the page
 * or across a row does not loop around through the bottom and top of the cards.
 *
 * A pill can sit anywhere along its arrow. Sibling choices start at the same point, so near the
 * middle of their arrows the pills would pile up; near the chapters they point at, the arrows are
 * a full card apart. Each pill is therefore put at the spot that overlaps least with the other
 * pills, the cards and the add buttons, preferring the middle of the arrow. Every pill is then
 * reconsidered against where the others ended up, a few times over, so the order the choices are
 * given in does not decide who gets the best spot.
 *
 * @param edges choices, each with id, fromNodeId, toNodeId and an optional label
 * @param positions card positions keyed by chapter id, from layoutStoryGraph
 * @param size nodeWidth, nodeHeight and the canvas width and height, from layoutStoryGraph
 * @returns one entry per drawable choice: { edge, path, label }, where label is null for a blank
 *   label, or { text, fullText, x, y, width, height } with x and y at the pill's center. A choice
 *   whose chapter is missing, or that returns to the same chapter, is left out.
 */
export function layoutStoryEdges(edges, positions, { nodeWidth, nodeHeight, width, height }) {
  const rectOf = (position) => ({ ...position, width: nodeWidth, height: nodeHeight })
  const obstacles = []
  for (const position of positions.values()) {
    obstacles.push({
      left: position.x,
      top: position.y,
      right: position.x + nodeWidth,
      bottom: position.y + nodeHeight,
    })
    // The round add button hangs half below the card.
    const centerX = position.x + nodeWidth / 2
    const bottom = position.y + nodeHeight
    obstacles.push({
      left: centerX - ADD_BUTTON_RADIUS,
      top: bottom - ADD_BUTTON_RADIUS,
      right: centerX + ADD_BUTTON_RADIUS,
      bottom: bottom + ADD_BUTTON_RADIUS,
    })
  }

  // The arrows first, and for each pill every spot it could take.
  const items = []
  for (const edge of edges) {
    const fromPosition = positions.get(edge.fromNodeId)
    const toPosition = positions.get(edge.toNodeId)
    if (!fromPosition || !toPosition || edge.fromNodeId === edge.toNodeId) {
      continue
    }
    const { fromSide, toSide, start, end, delta } = chooseAnchors(rectOf(fromPosition), rectOf(toPosition))
    // Control points stand off from each card along the side the arrow uses.
    const reachOut = clamp(Math.abs(dot(NORMALS[fromSide], delta)) / 2, 16, 48)
    const reachIn = clamp(Math.abs(dot(NORMALS[toSide], delta)) / 2, 16, 48)
    const curve = [
      start,
      [start[0] + NORMALS[fromSide][0] * reachOut, start[1] + NORMALS[fromSide][1] * reachOut],
      [end[0] + NORMALS[toSide][0] * reachIn, end[1] + NORMALS[toSide][1] * reachIn],
      end,
    ]
    const item = {
      edge,
      path: `M ${start[0]} ${start[1]} C ${curve[1][0]} ${curve[1][1]}, ${curve[2][0]} ${curve[2][1]}, ${end[0]} ${end[1]}`,
      label: null,
    }
    const fullText = edge.label?.trim()
    if (fullText) {
      const text = fullText.length > MAX_LABEL_CHARS ? `${fullText.slice(0, MAX_LABEL_CHARS - 1)}…` : fullText
      const pillWidth = text.length * CHAR_WIDTH + 2 * LABEL_PADDING
      item.label = { text, fullText, width: pillWidth, height: LABEL_HEIGHT }
      item.spots = LABEL_POSITIONS.flatMap((t) => LABEL_OFFSETS.map((offset) => {
        const [rawX, rawY] = pointOnCurve(curve, t)
        // Keep the pill inside the canvas, which cannot be scrolled to the left of or above its edge.
        const x = clamp(rawX, pillWidth / 2, Math.max(pillWidth / 2, width - pillWidth / 2))
        const y = clamp(rawY + offset, LABEL_HEIGHT / 2, Math.max(LABEL_HEIGHT / 2, height - LABEL_HEIGHT / 2))
        return {
          t,
          offset,
          x,
          y,
          box: {
            left: x - pillWidth / 2 - LABEL_MARGIN,
            right: x + pillWidth / 2 + LABEL_MARGIN,
            top: y - LABEL_HEIGHT / 2 - LABEL_MARGIN,
            bottom: y + LABEL_HEIGHT / 2 + LABEL_MARGIN,
          },
        }
      }))
    }
    items.push(item)
  }

  // Only what lies near an arrow can get in the way of its pill, so each pill is checked against
  // the cards and pills inside the area its candidate spots cover, not the whole graph.
  const labelled = items.filter((item) => item.label)
  for (const item of labelled) {
    item.region = {
      left: Math.min(...item.spots.map((spot) => spot.box.left)),
      right: Math.max(...item.spots.map((spot) => spot.box.right)),
      top: Math.min(...item.spots.map((spot) => spot.box.top)),
      bottom: Math.max(...item.spots.map((spot) => spot.box.bottom)),
    }
    item.nearbyObstacles = obstacles.filter((obstacle) => overlapArea(item.region, obstacle) > 0)
  }

  // Put each pill where it overlaps least with the others as they stand, and repeat until none move.
  const chosen = new Map() // item -> the spot it currently holds
  for (let pass = 0; pass < PLACEMENT_PASSES; pass += 1) {
    let moved = false
    for (const item of labelled) {
      const others = labelled
        .filter((other) => other !== item && chosen.has(other) && overlapArea(item.region, chosen.get(other).box) > 0)
        .map((other) => chosen.get(other).box)
      const nearby = item.nearbyObstacles
      let best = null
      for (const spot of item.spots) {
        // Covering a card hides its title and covering another pill hides its text, so both cost
        // the same. Being far from the middle of the arrow, or off the arrow, costs a little.
        const clash = 4 * others.reduce((sum, other) => sum + overlapArea(spot.box, other), 0)
          + 4 * nearby.reduce((sum, other) => sum + overlapArea(spot.box, other), 0)
        const score = clash + Math.abs(spot.t - 0.5) * 50 + Math.abs(spot.offset) * 0.5
        if (!best || score < best.score) {
          best = { score, spot }
        }
      }
      if (chosen.get(item) !== best.spot) {
        chosen.set(item, best.spot)
        moved = true
      }
    }
    if (!moved) {
      break
    }
  }

  return items.map((item) => {
    if (!item.label) {
      return { edge: item.edge, path: item.path, label: null }
    }
    const { x, y } = chosen.get(item)
    return { edge: item.edge, path: item.path, label: { ...item.label, x, y } }
  })
}
