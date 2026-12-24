import type { AccountGroupRecord } from '@repo/wallet-core'

import { GeneratedAvatar } from '@/common/GeneratedAvatar'

type Props = {
  account: Pick<AccountGroupRecord, 'id' | 'name'>
  size?: number
}

/** An account's picture, the same whatever it is renamed to. */
export function AccountAvatar({ account, size = 40 }: Props) {
  return <GeneratedAvatar seed={account.id} name={account.name} size={size} />
}
