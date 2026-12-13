import type { GPUDrawElementImageSourceView } from 'react-native-webgpu'
import type { TgpuRoot, TgpuTexture, TgpuTextureView } from 'typegpu'
import * as d from 'typegpu/data'

/** Mips stop before either side drops below this many texels. */
const MIN_MIP_SIDE = 16

/**
 * Snapshots of every page, one array layer each: page `index` lives in layer
 * `index`, so a turn between any two pages finds both.
 */
export type SlotTexture = {
  /** Owns the mip chain. */
  texture: TgpuTexture
  /** Sampled by the shader. */
  view: TgpuTextureView<d.WgslTexture2dArray<d.F32>>
  raw: GPUTexture
  /** Texels of mip 0. */
  width: number
  height: number
}

function countMipLevels(width: number, height: number) {
  let levels = 1
  while (Math.min(width >> levels, height >> levels) >= MIN_MIP_SIDE) levels++
  return levels
}

/**
 * One layer per page, as many as WebGPU allows in an array (at least 256).
 * Memory grows with the page count, alongside the live pages themselves: the
 * carousel keeps every one of them mounted.
 */
export function createSlotTexture(
  root: TgpuRoot,
  width: number,
  height: number,
  pageCount: number,
): SlotTexture {
  const texture = root
    .createTexture({
      size: [width, height, Math.max(1, pageCount)],
      format: 'rgba8unorm',
      mipLevelCount: countMipLevels(width, height),
    })
    // `render` for the mip blits.
    .$usage('sampled', 'render')
  return {
    texture,
    view: texture.createView(d.texture2dArray(d.f32)),
    raw: root.unwrap(texture),
    width,
    height,
  }
}

/**
 * Snapshots `page` into one slot's top level, stretched to the slot's size.
 * The mip chain is not rebuilt here: rebuilding covers every layer (TypeGPU
 * cannot target one), so a burst of writes ends with one
 * {@link rebuildSlotMips} instead of one per page.
 *
 * Must run on the main JS runtime, where `drawElementImageToTexture` resolves
 * the view. Rejects when the view has no pixels yet.
 */
export async function writeSlot(
  root: TgpuRoot,
  slots: SlotTexture,
  slot: number,
  page: GPUDrawElementImageSourceView,
) {
  await root.device.queue.drawElementImageToTexture(
    { source: page },
    {
      texture: slots.raw,
      origin: { x: 0, y: 0, z: slot },
      size: { width: slots.width, height: slots.height },
    },
  )
}

/**
 * Rebuilds every slot's mips from its top level. The blur reads the mips to
 * widen its kernel without adding taps; they are filtered halvings on the
 * GPU, so the frosted glass does not shimmer.
 */
export function rebuildSlotMips(slots: SlotTexture) {
  // Writes were issued before their promises resolved: the blits see them.
  slots.texture.generateMipmaps()
}
