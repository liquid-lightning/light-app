import { type ChainId, isTestChain } from '@repo/wallet-core'
import { Chip } from 'heroui-native'

import { TestNetworkChip } from '@/common/TestNetworkChip'

/** A network by name; its id tells a test one, whatever it is called. */
export function NetworkChip({ id, name }: { id: ChainId; name: string }) {
  if (isTestChain(id)) return <TestNetworkChip label={name} />

  return (
    <Chip size='sm' variant='soft' color='default' className='self-center'>
      {name}
    </Chip>
  )
}
