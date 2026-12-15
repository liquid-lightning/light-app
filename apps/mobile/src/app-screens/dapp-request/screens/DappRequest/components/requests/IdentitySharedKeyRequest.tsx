import type { ConfirmationRequest, IdentitySharedKeyConfirmationData } from '@repo/wallet-core'
import { ListGroup, Separator } from 'heroui-native'
import { UsersIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationRow,
  ConfirmationSection,
  DappProvided,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/components/use-respond'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

import { Fingerprint, IdentitySection, UnreadableText } from './IdentityParts'
import { TextBlock } from './TextBlock'

type Props = { id: string; request: ConfirmationRequest; data: IdentitySharedKeyConfirmationData }

/** A dapp asks for a key shared between its identity and another party. */
export function IdentitySharedKeyRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      network={data.network}
      title={t('Derive a shared key')}
      statement={t(
        'The dapp asks for a key shared between its identity and another party. The key lets the dapp read what that party encrypts for this identity. Deriving the key moves no funds.',
      )}
      confirmLabel={t('Derive')}
      onConfirm={() => respond()}
    >
      <IdentitySection identity={data.identity} index={data.index} />
      <ConfirmationSection title={t('Other party')}>
        <ListGroup.Item>
          <ListGroup.ItemPrefix>
            <UiLucideIcon as={UsersIcon} size={20} className='text-muted' />
          </ListGroup.ItemPrefix>
          <ListGroup.ItemContent className='gap-0.5'>
            <Fingerprint value={data.theirPublicKeyFingerprint} />
            <DappProvided className='self-start'>
              {t('Public key fingerprint, provided by the dapp')}
            </DappProvided>
          </ListGroup.ItemContent>
        </ListGroup.Item>
      </ConfirmationSection>
      <TextBlock title={t('Purpose')} isByDapp>
        {data.kdfInfoText ?? <UnreadableText fingerprint={data.kdfInfoFingerprint} />}
      </TextBlock>
      <ConfirmationDetails>
        <ListGroup>
          <ConfirmationRow
            label={t("Other party's public key")}
            value={data.theirPublicKey}
            isMono
          />
          <Separator />
          <ConfirmationRow label={t('Purpose, as hex')} value={data.kdfInfo} isMono />
          <Separator />
          <ConfirmationRow
            label={t('Salt, as hex')}
            value={data.kdfSalt || t('None')}
            isMono={data.kdfSalt !== ''}
          />
          <Separator />
          <ConfirmationRow label={t('Key type')} value='NIST P-256' />
          <Separator />
          <ConfirmationRow label={t('Key derivation')} value='HKDF-SHA256' />
        </ListGroup>
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
