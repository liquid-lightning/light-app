import type {
  BitcoinGetAccountAddressesConfirmationData,
  ConfirmationRequest,
} from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import { ConfirmationRow } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'

type Props = {
  id: string
  request: ConfirmationRequest
  data: BitcoinGetAccountAddressesConfirmationData
}

/** A dapp asks to read this account's Bitcoin address. */
export function BitcoinGetAccountAddressesRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Share Bitcoin address?')}
      statement={t("A dapp wants to read this account's Bitcoin address. Sharing moves no funds.")}
      confirmLabel={t('Share')}
      onConfirm={() => respond()}
    >
      <ListGroup>
        <ConfirmationRow label={t('Account')} value={data.account} />
        <Separator />
        <ConfirmationRow label={t('Address')} value={data.address} isMono />
      </ListGroup>
    </ConfirmationPage>
  )
}
