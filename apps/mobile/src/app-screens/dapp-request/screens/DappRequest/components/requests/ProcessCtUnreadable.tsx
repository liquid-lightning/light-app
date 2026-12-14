import type { ConfirmationRequest } from '@repo/wallet-core'
import { Button } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/components/confirmation-entry'
import { ConfirmationLayout } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationLayout'
import { walletCore } from '@/core/wallet'

type Props = { request: ConfirmationRequest; network: string | undefined }

/** A contract action whose data the wallet could not read; it can only be closed, which rejects it. */
export function ProcessCtUnreadable({ request, network }: Props) {
  const { t } = useTranslation()
  const { id, isBusy } = useConfirmationEntry()

  return (
    <ConfirmationLayout
      requester={request.requester}
      network={network}
      title={t("This request can't be shown")}
      statement={t(
        'The wallet could not read what the dapp asked for, so nothing was signed or sent.',
      )}
      footer={
        <Button
          variant='secondary'
          isDisabled={isBusy}
          onPress={() => walletCore.confirmations.dismiss(id)}
        >
          <Button.Label>{t('Close')}</Button.Label>
        </Button>
      }
    />
  )
}
