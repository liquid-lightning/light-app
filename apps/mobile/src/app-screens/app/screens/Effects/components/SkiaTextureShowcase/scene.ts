import { type SkCanvas, Skia, StrokeCap, TileMode, vec } from 'react-native-skia'
// Addons import bare `three`, which Metro aliases to the WebGPU build so the
// addon and the scene share one copy of three.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  Scene,
} from 'three/webgpu'

import { createSkiaTexture, fitDistance, type ThreeSceneFactory } from '@/core/three'

/** Texture edge in pixels: about what a face covers on screen at 2×. */
const TEXTURE = 512

/**
 * Builds the dial's paints once; `draw` only draws. `dispose` releases the
 * paints, which an idle runtime would otherwise keep until it collects garbage.
 */
function makeDialPainter() {
  'worklet'
  const center = TEXTURE / 2
  const radius = TEXTURE * 0.42

  const face = Skia.Paint()
  face.setShader(
    Skia.Shader.MakeRadialGradient(
      vec(center, center),
      TEXTURE * 0.75,
      [Skia.Color('#f8fafc'), Skia.Color('#cbd5e1')],
      null,
      TileMode.Clamp,
    ),
  )

  const tick = Skia.Paint()
  tick.setColor(Skia.Color('#334155'))
  tick.setStrokeCap(StrokeCap.Round)

  const hand = Skia.Paint()
  hand.setColor(Skia.Color('#0f172a'))
  hand.setStrokeCap(StrokeCap.Round)

  const secondHand = Skia.Paint()
  secondHand.setColor(Skia.Color('#e11d48'))
  secondHand.setStrokeCap(StrokeCap.Round)
  secondHand.setStrokeWidth(5)

  const drawHand = (canvas: SkCanvas, turns: number, length: number, paint: typeof hand) => {
    const angle = turns * Math.PI * 2 - Math.PI / 2
    canvas.drawLine(
      center,
      center,
      center + Math.cos(angle) * radius * length,
      center + Math.sin(angle) * radius * length,
      paint,
    )
  }

  const draw = (canvas: SkCanvas, time: Date) => {
    canvas.drawRect(Skia.XYWHRect(0, 0, TEXTURE, TEXTURE), face)

    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0
      const angle = (i / 60) * Math.PI * 2
      const inner = radius * (major ? 0.82 : 0.9)
      tick.setStrokeWidth(major ? 7 : 3)
      canvas.drawLine(
        center + Math.cos(angle) * inner,
        center + Math.sin(angle) * inner,
        center + Math.cos(angle) * radius,
        center + Math.sin(angle) * radius,
        tick,
      )
    }

    const seconds = time.getSeconds()
    const minutes = time.getMinutes() + seconds / 60
    const hours = (time.getHours() % 12) + minutes / 60

    hand.setStrokeWidth(14)
    drawHand(canvas, hours / 12, 0.5, hand)
    hand.setStrokeWidth(9)
    drawHand(canvas, minutes / 60, 0.75, hand)
    drawHand(canvas, seconds / 60, 0.85, secondHand)
    canvas.drawCircle(center, center, 12, secondHand)
  }

  return {
    draw,
    dispose: () => {
      face.dispose()
      tick.dispose()
      hand.dispose()
      secondHand.dispose()
    },
  }
}

/**
 * A rounded cube whose faces are a watch dial drawn by Skia.
 *
 * Skia draws straight into the texture three samples, with no copy, so any
 * Skia drawing — text, paths, gradients, charts — can dress a 3D surface. The
 * dial is redrawn once a second, when the time it shows changes, not every
 * frame: the texture keeps its pixels between draws.
 */
export const makeDialCubeScene: ThreeSceneFactory = ({ device, size }) => {
  'worklet'
  const scene = new Scene()
  scene.background = new Color('#0f172a')

  const camera = new PerspectiveCamera(38, size.width / size.height, 0.1, 50)
  // Fits the spinning cube (radius ~1.7 with padding) on both axes.
  camera.position.set(0, 0, fitDistance(camera, 1.7))

  // Requires Skia's device: the scene renders with `device: 'skia'`.
  const dial = createSkiaTexture(device, { width: TEXTURE, height: TEXTURE })

  const geometry = new RoundedBoxGeometry(1.8, 1.8, 1.8, 6, 0.22)
  const material = new MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0.05 })
  material.colorNode = dial.colorNode
  const cube = new Mesh(geometry, material)
  scene.add(cube)

  scene.add(new AmbientLight('#ffffff', 0.7))
  const key = new DirectionalLight('#ffffff', 2.2)
  key.position.set(3, 4, 5)
  scene.add(key)

  const dialPainter = makeDialPainter()
  let shownSecond = -1

  return {
    scene,
    camera,
    update: seconds => {
      const now = Date.now()
      const second = Math.floor(now / 1000)
      if (second !== shownSecond) {
        shownSecond = second
        dial.draw(canvas => dialPainter.draw(canvas, new Date(now)))
      }

      cube.rotation.y = seconds * 0.45
      cube.rotation.x = Math.sin(seconds * 0.35) * 0.45
    },
    dispose: () => {
      geometry.dispose()
      material.dispose()
      dial.dispose()
      dialPainter.dispose()
    },
  }
}
