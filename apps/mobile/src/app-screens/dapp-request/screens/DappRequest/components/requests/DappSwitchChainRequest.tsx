import type { ConfirmationRequest, DappSwitchChainConfirmationData } from '@repo/wallet-core'
import { Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationRow, ConfirmationSection } from '../ConfirmationParts'
import { useRespond } from '../use-respond'

type Props = { id: string; request: ConfirmationRequest; data: DappSwitchChainConfirmationData }

/** A known network a dapp asks to use with the accounts it is connected to. */
export function DappSwitchChainRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)

  return (
    <ConfirmationPage
      request={request}
      title={t('Use {{name}}', { name: data.chainName })}
      statement={t('The dapp asks to use this network with the connected accounts.')}
      confirmLabel={t('Use network')}
      onConfirm={() => respond()}
    >
      <ConfirmationSection title={t('Network')}>
        <ConfirmationRow label={t('Name')} value={data.chainName} />
        <Separator />
        <ConfirmationRow label={t('Chain ID')} value={data.chainId} isMono />
      </ConfirmationSection>
    </ConfirmationPage>
  )
}
