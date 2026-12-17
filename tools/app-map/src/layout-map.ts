import type { Edge, Node } from '@xyflow/react'

import type { MapEntry, MapGroup, MapScreen } from './map-data'

export const SCREEN_WIDTH = 260
// The card's padding, URL lines, story switcher and gaps, plus the screenshot at the card's
// inner width (236px) and the simulator's aspect ratio (1206×2622).
export const SCREEN_HEIGHT = 626
export const GROUP_WIDTH = 220
export const GROUP_HEIGHT = 76
// Between sibling subtrees, and between the rows of two tree levels.
const GAP_X = 40
const GAP_Y = 120

export type ScreenFlowNode = Node<{ screen: MapScreen }, 'screen'>
// `group` is React Flow's own node type.
export type GroupFlowNode = Node<{ group: MapGroup }, 'layout'>
export type MapFlowNode = ScreenFlowNode | GroupFlowNode
/** A tree edge drawn along a path the layout computed. */
export type TreeFlowEdge = Edge<{ path: string }, 'tree'>

const nodeId = (entry: MapEntry) => `${entry.kind}:${entry.id}`

const sizeOf = (entry: MapEntry) =>
  entry.kind === 'screen'
    ? { width: SCREEN_WIDTH, height: SCREEN_HEIGHT }
    : { width: GROUP_WIDTH, height: GROUP_HEIGHT }

/**
 * Lays the route tree out top-down, in route order: every subtree takes its own column
 * span, a layout sits centred over its children, and each tree level is one row. Subtrees
 * never share columns, so an edge (layout → bus line under its row → child) crosses no
 * node and no other layout's edges.
 */
export function layoutMap(root: MapGroup): { nodes: MapFlowNode[]; edges: TreeFlowEdge[] } {
  const subtreeWidths = new Map<MapEntry, number>()
  const subtreeWidth = (entry: MapEntry): number => {
    const known = subtreeWidths.get(entry)

    if (known !== undefined) return known

    const width =
      entry.kind === 'screen'
        ? SCREEN_WIDTH
        : Math.max(
            GROUP_WIDTH,
            entry.children.reduce((sum, child) => sum + subtreeWidth(child), 0) +
              GAP_X * (entry.children.length - 1),
          )

    subtreeWidths.set(entry, width)

    return width
  }

  const placed: { entry: MapEntry; x: number; depth: number }[] = []
  const levelHeights: number[] = []
  const place = (entry: MapEntry, left: number, depth: number) => {
    const span = subtreeWidth(entry)
    const size = sizeOf(entry)

    placed.push({ entry, x: left + (span - size.width) / 2, depth })
    levelHeights[depth] = Math.max(levelHeights[depth] ?? 0, size.height)

    if (entry.kind === 'screen') return

    const childrenSpan =
      entry.children.reduce((sum, child) => sum + subtreeWidth(child), 0) +
      GAP_X * (entry.children.length - 1)
    let cursor = left + (span - childrenSpan) / 2

    for (const child of entry.children) {
      place(child, cursor, depth + 1)
      cursor += subtreeWidth(child) + GAP_X
    }
  }

  place(root, 0, 0)

  const levelTops = levelHeights.reduce<number[]>(
    (tops, _, depth) => [...tops, depth ? tops[depth - 1] + levelHeights[depth - 1] + GAP_Y : 0],
    [],
  )
  const centers = new Map(placed.map(({ entry, x }) => [entry, x + sizeOf(entry).width / 2]))
  const nodes = placed.map(({ entry, x, depth }): MapFlowNode => {
    const position = { x, y: levelTops[depth] }

    if (entry.kind === 'screen') {
      return {
        id: nodeId(entry),
        type: 'screen',
        position,
        data: { screen: entry },
        ...sizeOf(entry),
      }
    }

    return { id: nodeId(entry), type: 'layout', position, data: { group: entry }, ...sizeOf(entry) }
  })
  const edges = placed.flatMap(({ entry, depth }) => {
    if (entry.kind === 'screen') return []

    const from = centers.get(entry) ?? 0
    const top = levelTops[depth] + GROUP_HEIGHT
    // The bus runs in the gap under this layout's row, within its own subtree's columns.
    const bus = levelTops[depth] + levelHeights[depth] + GAP_Y / 2

    return entry.children.map((child): TreeFlowEdge => ({
      id: `${nodeId(entry)}->${nodeId(child)}`,
      source: nodeId(entry),
      target: nodeId(child),
      type: 'tree',
      data: {
        path: `M ${from} ${top} V ${bus} H ${centers.get(child) ?? 0} V ${levelTops[depth + 1]}`,
      },
    }))
  })

  return { nodes, edges }
}
