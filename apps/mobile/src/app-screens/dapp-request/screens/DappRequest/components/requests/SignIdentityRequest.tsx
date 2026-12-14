import type { ConfirmationRequest, SignIdentityConfirmationData } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationRow,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/components/use-respond'

import { IdentitySection, UnreadableText } from './IdentityParts'
import { TextBlock } from './TextBlock'

type Props = { id: string; request: ConfirmationRequest; data: SignIdentityConfirmationData }

/** A dapp asks for a challenge signed with the identity key it was given. */
export function SignIdentityRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Prove an identity')}
      statement={t(
        'The dapp asks for a challenge signed with the identity key. Signing moves no funds.',
      )}
      confirmLabel={t('Sign')}
      onConfirm={() => respond()}
    >
      <IdentitySection identity={data.identity} index={data.index} />
      <TextBlock title={t('Challenge')} isByDapp>
        {data.text ?? <UnreadableText fingerprint={data.fingerprint} />}
      </TextBlock>
      <ConfirmationDetails summary={t('Full challenge')}>
        <ListGroup>
          <ConfirmationRow label={t('Challenge, as hex')} value={data.challenge} isMono />
          <Separator />
          <ConfirmationRow label={t('Key type')} value='NIST P-256' />
        </ListGroup>
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
