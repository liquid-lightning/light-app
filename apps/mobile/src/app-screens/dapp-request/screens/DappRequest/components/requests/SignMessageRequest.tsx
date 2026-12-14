import type { ConfirmationRequest, SignMessageConfirmationData } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationRow,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/components/use-respond'

import { TextBlock } from './TextBlock'

type Props = { id: string; request: ConfirmationRequest; data: SignMessageConfirmationData }

/** A dapp asks this account to sign a message with one of its addresses. */
export function SignMessageRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Sign a message')}
      statement={t('Proves control of an address in this account. Signing moves no funds.')}
      confirmLabel={t('Sign')}
      onConfirm={() => respond()}
    >
      <TextBlock title={t('Message')} isByDapp>
        {data.message}
      </TextBlock>
      <ConfirmationDetails summary={t('Signing address')}>
        <ListGroup>
          <ConfirmationRow label={t('Signing address')} value={data.address} isMono />
          <Separator />
          <ConfirmationRow label={t('Signature')} value={data.protocol.toUpperCase()} />
        </ListGroup>
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
