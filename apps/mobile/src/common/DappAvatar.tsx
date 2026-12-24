import type { DappRequester } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import { GeneratedAvatar } from '@/common/GeneratedAvatar'

type Props = {
  requester: DappRequester
  size?: number
}

/** A dapp's picture, drawn from its site: a dapp that only takes another's name looks different. */
export function DappAvatar({ requester, size = 40 }: Props) {
  const { t } = useTranslation()
  const name = dappName(requester, t)

  return <GeneratedAvatar seed={dappHost(requester) ?? name} name={name} size={size} />
}
