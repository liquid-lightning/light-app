import type { ChainRecord } from '@repo/wallet-core'

import { familyUi } from '@/common/chain-families'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** A network's mark and name, for the line that says which one a move goes through. */
export function NetworkName({ chain }: { chain: ChainRecord }) {
  return (
    <>
      <UiLucideIcon as={familyUi(chain.family).Icon} size={22} className='text-foreground' />
      <UiText variant='title-medium' className='shrink' numberOfLines={1}>
        {chain.name}
      </UiText>
    </>
  )
}
