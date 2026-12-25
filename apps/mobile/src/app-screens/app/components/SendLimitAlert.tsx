import type { Msat } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'

type Props = {
  /** The most the channels can send of `asset`. */
  canSend: Msat
  asset: MsatDisplayAsset
  /** Where a channel is opened; the alert only tells of it unless set. */
  openChannelHref?: Href
}

/** A Lightning payment is more than the channels can send, and what to do about it. */
export function SendLimitAlert({ canSend, asset, openChannelHref }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()

  return (
    <Alert status='danger'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>
          {t('You can send up to {{amount}} over Lightning', { amount: format(canSend, asset) })}
        </Alert.Title>
        <Alert.Description>{t('Open a channel to send more.')}</Alert.Description>
        {openChannelHref !== undefined && (
          <Link href={openChannelHref} asChild>
            <Button size='sm' className='mt-2 self-start'>
              {t('Open a channel')}
            </Button>
          </Link>
        )}
      </Alert.Content>
    </Alert>
  )
}
