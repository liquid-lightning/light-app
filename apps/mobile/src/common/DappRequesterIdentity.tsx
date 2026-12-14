import { type DappRequester, hostOf } from '@repo/wallet-core'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { UiText } from '@/ui/UiText'

/**
 * The dapp's host: the origin WalletConnect Verify attested (`VALID` and `INVALID`), else the url
 * the dapp claims (`UNKNOWN`, shown as unverified). None for an unreadable url.
 */
export function dappHost(requester: DappRequester): string | undefined {
  return requester.verified.validation === 'UNKNOWN'
    ? hostOf(requester.metadata.url)
    : hostOf(requester.verified.origin)
}

/** The host the dapp claims in its metadata, which an `INVALID` verification contradicts. */
export function dappClaimedHost(requester: DappRequester): string {
  return hostOf(requester.metadata.url) ?? requester.metadata.url
}

/** The name the dapp gives itself; else its claimed host; else "Unknown dapp". */
export function dappName(requester: DappRequester, t: TFunction): string {
  return requester.metadata.name.trim() || dappHost(requester) || t('Unknown dapp')
}

type Props = {
  requester: DappRequester
  /** Leaves out the `INVALID` warning where the page states it prominently itself. */
  hidesInvalid?: boolean
  className?: string
}

/**
 * How far WalletConnect Verify vouched for the dapp's claimed domain: nothing for `VALID`, a
 * muted "Unverified" for `UNKNOWN`, a warning for `INVALID`.
 */
export function DappVerification({ requester, hidesInvalid = false, className }: Props) {
  const { t } = useTranslation()
  const { validation } = requester.verified

  if (validation === 'UNKNOWN') {
    return (
      <UiText variant='body-small' className={`text-muted ${className ?? ''}`}>
        {t('Unverified')}
      </UiText>
    )
  }

  if (validation === 'INVALID' && !hidesInvalid) {
    return (
      <UiText variant='body-small' className={`text-warning ${className ?? ''}`}>
        {t('Claims to be {{claimed}} but is {{actual}}', {
          claimed: dappClaimedHost(requester),
          actual: hostOf(requester.verified.origin) ?? requester.verified.origin,
        })}
      </UiText>
    )
  }

  return null
}
