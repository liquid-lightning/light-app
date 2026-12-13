// Named imports only: the factory is a worklet, and worklets' import
// forwarding skips namespace imports.
import {
  color,
  float,
  instanceIndex,
  mix,
  positionLocal,
  sin,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  InstancedMesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  Scene,
} from 'three/webgpu'

import { fitDistance, type ThreeSceneFactory } from '@/core/three'

/** Columns and rows of the grid: 2,304 boxes, one draw call. */
const GRID = 48
const SPACING = 0.2

/**
 * A field of boxes rippling out from the centre.
 *
 * Every box is an instance of one mesh, so the whole field is a single draw
 * call, and the ripple runs in the vertex shader: each instance derives its
 * grid cell from `instanceIndex` and its height from a time uniform. Per
 * frame the CPU writes one float — nothing per box.
 */
export const makeWaveScene: ThreeSceneFactory = ({ size }) => {
  'worklet'
  const scene = new Scene()
  scene.background = new Color('#020617')

  const camera = new PerspectiveCamera(42, size.width / size.height, 0.1, 50)
  // Looks down at the field from above and in front, at the distance that
  // fits its middle (radius ~2.75) on both axes.
  camera.position.set(0, 4.2, 6.4).setLength(fitDistance(camera, 2.75))
  camera.lookAt(0, -0.4, 0)

  const time = uniform(0)
  const half = (GRID - 1) / 2
  const x = float(instanceIndex.mod(GRID)).sub(half).mul(SPACING)
  const z = float(instanceIndex.div(GRID)).sub(half).mul(SPACING)
  const ripple = vec2(x, z).length().mul(2.4).sub(time.mul(2.2))
  const height = sin(ripple).mul(0.32)

  const material = new MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.1 })
  material.positionNode = positionLocal.add(vec3(x, height, z))
  material.colorNode = mix(color('#0e7490'), color('#c4b5fd'), height.mul(1.5).add(0.5))

  const geometry = new BoxGeometry(SPACING * 0.82, SPACING * 0.82, SPACING * 0.82)
  // Instance matrices start as identity; the shader places every box.
  const field = new InstancedMesh(geometry, material, GRID * GRID)
  // The shader moves vertices beyond the identity bounds, so CPU culling
  // would get them wrong.
  field.frustumCulled = false
  scene.add(field)

  scene.add(new AmbientLight('#ffffff', 0.5))
  const key = new DirectionalLight('#ffffff', 2)
  key.position.set(2, 5, 3)
  scene.add(key)

  return {
    scene,
    camera,
    update: seconds => {
      time.value = seconds
    },
    dispose: () => {
      geometry.dispose()
      material.dispose()
    },
  }
}
