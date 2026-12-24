import type { ConfirmationRequest, LightningSignMessageConfirmationData } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'

import { TextBlock } from './TextBlock'

type Props = {
  id: string
  request: ConfirmationRequest
  data: LightningSignMessageConfirmationData
}

/** A dapp asks this account's Lightning node to sign a message with its node key. */
export function LightningSignMessageRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()

  return (
    <ConfirmationPage
      request={request}
      title={t('Sign a message')}
      statement={t(
        "Proves control of this account's Lightning node. Signing with the node key moves no funds.",
      )}
      signer={t('Signing with {{account}}', {
        account: signerName({ account: data.account, accountGroupId: data.scope.accountGroupId }),
      })}
      confirmLabel={t('Sign')}
      onConfirm={() => respond()}
    >
      <TextBlock title={t('Message')} isByDapp>
        {data.message}
      </TextBlock>
    </ConfirmationPage>
  )
}
