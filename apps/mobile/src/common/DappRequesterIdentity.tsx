import { type DappRequester, hostOf } from '@repo/wallet-core'
import { Alert, Chip } from 'heroui-native'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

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

/** What `INVALID` means, over anything the dapp asks for; nothing for any other dapp. */
export function ImpersonationNotice({ requester }: { requester: DappRequester }) {
  const { t } = useTranslation()

  if (requester.verified.validation !== 'INVALID') return null

  return (
    <Alert status='danger'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>
          {t('This dapp claims to be {{claimed}} but is {{host}}', {
            claimed: dappClaimedHost(requester),
            host: hostOf(requester.verified.origin) ?? requester.verified.origin,
          })}
        </Alert.Title>
        <Alert.Description>{t('It may be impersonating another site.')}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}

type Props = {
  requester: DappRequester
  /** Leaves out the `INVALID` warning where the page states it itself (`ImpersonationNotice`). */
  hidesInvalid?: boolean
  className?: string
}

/**
 * How far WalletConnect Verify vouched for the dapp's claimed domain: nothing for `VALID`, a
 * default "Unverified" chip for `UNKNOWN`, a warning chip for `INVALID`.
 */
export function DappVerification({ requester, hidesInvalid = false, className }: Props) {
  const { t } = useTranslation()
  const { validation } = requester.verified

  if (validation === 'UNKNOWN') {
    return (
      <Chip size='sm' variant='soft' color='default' className={className}>
        {t('Unverified')}
      </Chip>
    )
  }

  if (validation === 'INVALID' && !hidesInvalid) {
    return (
      <Chip size='sm' variant='soft' color='warning' className={className}>
        {t('Claims to be {{claimed}} but is {{actual}}', {
          claimed: dappClaimedHost(requester),
          actual: hostOf(requester.verified.origin) ?? requester.verified.origin,
        })}
      </Chip>
    )
  }

  return null
}
