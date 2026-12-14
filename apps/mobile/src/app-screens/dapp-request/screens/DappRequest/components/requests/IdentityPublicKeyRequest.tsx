import type { ConfirmationRequest, IdentityPublicKeyConfirmationData } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationRow,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/components/use-respond'

import { IdentitySection } from './IdentityParts'

type Props = { id: string; request: ConfirmationRequest; data: IdentityPublicKeyConfirmationData }

/** A dapp asks for the public key of its identity. */
export function IdentityPublicKeyRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Share an identity key')}
      statement={t(
        "The dapp asks for the public key of its identity. Sharing the key moves no funds and doesn't sign anything.",
      )}
      confirmLabel={t('Share')}
      onConfirm={() => respond()}
    >
      <IdentitySection identity={data.identity} index={data.index} />
      <ConfirmationDetails>
        <ListGroup>
          <ConfirmationRow label={t('Identity, as requested')} value={data.identity} isMono />
          <Separator />
          <ConfirmationRow label={t('Key type')} value='NIST P-256' />
        </ListGroup>
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
