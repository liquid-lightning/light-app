import {
  Background,
  Controls,
  type EdgeTypes,
  MiniMap,
  type NodeTypes,
  Panel,
  ReactFlow,
} from '@xyflow/react'
import { type ReactNode, Suspense, use, useState } from 'react'

import { GroupNode } from './components/GroupNode'
import { ScreenNode } from './components/ScreenNode'
import { ScreenPanel } from './components/ScreenPanel'
import { TreeEdge } from './components/TreeEdge'
import type { MapFlowNode } from './layout-map'
import { mapPromise } from './load-map'
import type { MapScreen } from './map-data'
import { type ScreenSelection, ScreenSelectionContext } from './screen-selection'

const NODE_TYPES: NodeTypes = { screen: ScreenNode, layout: GroupNode }
const EDGE_TYPES: EdgeTypes = { tree: TreeEdge }

const minimapColor = (node: MapFlowNode) => (node.type === 'screen' ? '#3f3f46' : '#0ea5e9')

function Message({ children }: { children: ReactNode }) {
  return (
    <div className='grid h-full place-items-center p-6 text-center text-sm text-neutral-400'>
      {children}
    </div>
  )
}

function MapView() {
  const loaded = use(mapPromise)
  const [openedScreen, setOpenedScreen] = useState<MapScreen | null>(null)
  const [storyIndexes, setStoryIndexes] = useState<Record<string, number>>({})

  if (loaded.status === 'missing') {
    return (
      <Message>
        No map data: run <code className='font-mono text-neutral-200'>bun run app-map:data</code> at
        the repository root after a Storybook capture run.
      </Message>
    )
  }

  const { map, nodes, edges } = loaded
  const screens = nodes.filter(node => node.type === 'screen').length
  const stories = nodes.reduce(
    (sum, node) => sum + (node.type === 'screen' ? node.data.screen.stories.length : 0),
    0,
  )
  const selection: ScreenSelection = {
    openScreen: setOpenedScreen,
    storyIndex: screenId => storyIndexes[screenId] ?? 0,
    showStory: (screenId, index) => setStoryIndexes(indexes => ({ ...indexes, [screenId]: index })),
  }

  return (
    <ScreenSelectionContext value={selection}>
      <div className='relative h-full w-full'>
        <ReactFlow
          defaultNodes={nodes}
          defaultEdges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          // Edges follow the laid-out paths, so nodes stay where the layout put them.
          nodesDraggable={false}
          nodesConnectable={false}
          fitView
          minZoom={0.03}
          maxZoom={2}
          onPaneClick={() => setOpenedScreen(null)}
        >
          <Background gap={32} />
          <Controls showInteractive={false} />
          <MiniMap<MapFlowNode> pannable zoomable nodeColor={minimapColor} />
          <Panel
            position='top-left'
            className='rounded-xl bg-neutral-900/90 px-4 py-3 text-neutral-100 shadow-lg'
          >
            <h1 className='text-sm font-semibold'>Lightspear app map</h1>
            <p className='text-xs text-neutral-400'>
              {screens} screens · {stories} stories · captured{' '}
              {new Date(map.capture.generatedAt).toLocaleString()} on {map.capture.device}
            </p>
          </Panel>
        </ReactFlow>

        {openedScreen && (
          <ScreenPanel screen={openedScreen} onClose={() => setOpenedScreen(null)} />
        )}
      </div>
    </ScreenSelectionContext>
  )
}

export function App() {
  return (
    <Suspense fallback={<Message>Laying out the map…</Message>}>
      <MapView />
    </Suspense>
  )
}
