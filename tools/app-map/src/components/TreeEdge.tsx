import { BaseEdge, type EdgeProps } from '@xyflow/react'

import type { TreeFlowEdge } from '../layout-map'

/** An edge along the path the layout computed, not one React Flow routes between handles. */
export function TreeEdge({ id, data }: EdgeProps<TreeFlowEdge>) {
  return <BaseEdge id={id} path={data?.path ?? ''} />
}
