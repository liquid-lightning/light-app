import { ClipOp, Skia, TileMode } from 'react-native-skia'
// Named imports only: the factory is a worklet, and worklets' import
// forwarding skips namespace imports (`import * as THREE`), which would be
// copied into the worklet by value instead.
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  TorusKnotGeometry,
} from 'three/webgpu'

import { fitDistance, type ThreeSceneFactory, type ThreeSkiaScene } from '@/core/three'

/** Share of the height the frosted band covers, from the bottom edge. */
const BAND = 0.32
const BAND_INSET = 16
const BAND_RADIUS = 20

/**
 * A lit torus knot under a frosted band: a Skia backdrop blur of the three.js
 * frame, clipped to a rounded rect — a post-process three itself never runs.
 *
 * Runs on the three.js runtime, as does everything it returns, so the Skia
 * objects for the band are created there too, once.
 */
export const makeKnotScene: ThreeSceneFactory<ThreeSkiaScene> = ({ size }) => {
  'worklet'
  const scene = new Scene()
  scene.background = new Color('#0b1020')

  const camera = new PerspectiveCamera(40, size.width / size.height, 0.1, 50)
  // Fits the knot (radius ~2.4 with padding) on both axes, card or portrait.
  camera.position.set(0, 0, fitDistance(camera, 2.4))

  const geometry = new TorusKnotGeometry(1.1, 0.34, 256, 32, 2, 3)
  const material = new MeshStandardMaterial({
    color: '#a78bfa',
    metalness: 0.35,
    roughness: 0.25,
  })
  const knot = new Mesh(geometry, material)
  scene.add(knot)

  scene.add(new AmbientLight('#ffffff', 0.35))
  const key = new DirectionalLight('#ffffff', 2.4)
  key.position.set(3, 4, 5)
  scene.add(key)
  const rim = new PointLight('#22d3ee', 40, 20)
  rim.position.set(-3, -2, 2)
  scene.add(rim)

  const framePaint = Skia.Paint()
  const bandTint = Skia.Paint()
  bandTint.setColor(Skia.Color('rgba(255, 255, 255, 0.08)'))
  const bandBlur = Skia.ImageFilter.MakeBlur(18, 18, TileMode.Clamp, null)

  return {
    scene,
    camera,
    update: seconds => {
      knot.rotation.x = seconds * 0.4
      knot.rotation.y = seconds * 0.6
    },
    draw: (canvas, frame, view) => {
      canvas.drawImageRect(
        frame,
        Skia.XYWHRect(0, 0, frame.width(), frame.height()),
        Skia.XYWHRect(0, 0, view.width, view.height),
        framePaint,
      )

      const bandHeight = view.height * BAND
      const band = Skia.RRectXY(
        Skia.XYWHRect(
          BAND_INSET,
          view.height - bandHeight - BAND_INSET,
          view.width - BAND_INSET * 2,
          bandHeight,
        ),
        BAND_RADIUS,
        BAND_RADIUS,
      )

      canvas.save()
      canvas.clipRRect(band, ClipOp.Intersect, true)
      // A layer with a backdrop filter starts as the blurred content beneath it.
      canvas.saveLayer(undefined, null, bandBlur)
      canvas.restore()
      canvas.drawPaint(bandTint)
      canvas.restore()
    },
    dispose: () => {
      geometry.dispose()
      material.dispose()
      // Skia objects made on this runtime are otherwise freed only when it
      // collects garbage, which an idle runtime rarely does.
      framePaint.dispose()
      bandTint.dispose()
      bandBlur.dispose()
    },
  }
}
