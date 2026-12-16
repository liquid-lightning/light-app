/** The speeds every transfer is quoted at, slowest first; each family maps them to its targets. */
export const FEE_SPEEDS = ['slow', 'normal', 'fast'] as const

export type FeeSpeed = (typeof FEE_SPEEDS)[number]

/** The speed a transfer goes at unless another is chosen. */
export const DEFAULT_FEE_SPEED: FeeSpeed = 'fast'

/** The blocks to confirmation a family aims each speed at. */
export type FeeSpeedBlocks = Readonly<Record<FeeSpeed, number>>

/** The fee rate one speed is offered at, on every family that pays by size. */
export type SpeedRate = {
  feeRateSatPerKvb: number
  speed: FeeSpeed
  /** The blocks to confirmation the rate aims at. */
  targetBlocks: number
}

/** What the person picks on a dapp confirmation quoted at each speed, on every family. */
export type FeeSpeedChoice = { speed: FeeSpeed }

/** The speed a confirmation's `choice` (`FeeSpeedChoice`) names, else `DEFAULT_FEE_SPEED`. */
export function chosenSpeed(choice: unknown): FeeSpeed {
  const speed =
    typeof choice === 'object' && choice !== null && 'speed' in choice ? choice.speed : undefined

  return (FEE_SPEEDS as readonly unknown[]).includes(speed)
    ? (speed as FeeSpeed)
    : DEFAULT_FEE_SPEED
}
