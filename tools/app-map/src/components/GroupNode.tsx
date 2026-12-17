import { Handle, type NodeProps, Position } from '@xyflow/react'

import type { GroupFlowNode } from '../layout-map'
import type { MapEntry } from '../map-data'

const countScreens = (entry: MapEntry): number =>
  entry.kind === 'screen' ? 1 : entry.children.reduce((sum, child) => sum + countScreens(child), 0)

/** A route folder: the navigator its layout renders and how many screens it holds. */
export function GroupNode({ data: { group } }: NodeProps<GroupFlowNode>) {
  return (
    <div className='flex h-full w-full flex-col justify-center rounded-xl border border-white/15 bg-neutral-800 px-4 text-neutral-100'>
      <Handle type='target' position={Position.Top} isConnectable={false} className='opacity-0' />
      <p className='truncate font-mono text-sm' title={group.id || 'src/app'}>
        {group.name}
      </p>
      <p className='text-xs text-neutral-400'>
        {group.navigator ?? 'Folder'} · {countScreens(group)} screens
      </p>
      <Handle
        type='source'
        position={Position.Bottom}
        isConnectable={false}
        className='opacity-0'
      />
    </div>
  )
}
