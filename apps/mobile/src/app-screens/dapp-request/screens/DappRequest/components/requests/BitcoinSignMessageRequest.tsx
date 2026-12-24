import type { BitcoinSignMessageConfirmationData, ConfirmationRequest } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationRow,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'

import { TextBlock } from './TextBlock'

type Props = { id: string; request: ConfirmationRequest; data: BitcoinSignMessageConfirmationData }

/** A dapp asks this account to sign a message with its Bitcoin address. */
export function BitcoinSignMessageRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()

  return (
    <ConfirmationPage
      request={request}
      title={t('Sign a message')}
      statement={t('Proves control of an address in this account. Signing moves no funds.')}
      signer={t('Signing with {{account}}', { account: signerName(data) })}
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
          {/* The protocol's own name (ECDSA, BIP-322), not translated. */}
          <ConfirmationRow label={t('Signature')} value={data.protocol.toUpperCase()} />
        </ListGroup>
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
