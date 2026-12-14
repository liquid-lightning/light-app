import type { ConfirmationRequest, LiquidAddChainConfirmationData } from '@repo/wallet-core'
import { Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationNote, ConfirmationRow, ConfirmationSection } from '../ConfirmationParts'
import { useRespond } from '../use-respond'

type Props = { id: string; request: ConfirmationRequest; data: LiquidAddChainConfirmationData }

/** A Liquid network a dapp proposes to add, with what its backend gets to see. */
export function LiquidAddChainRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const backendNote = data.waterfalls
    ? t(
        "Only add networks you trust. The backend learns the account's public key, so it sees every address the wallet ever uses.",
      )
    : t('Only add networks you trust. The backend sees every address the wallet looks up.')

  return (
    <ConfirmationPage
      request={request}
      title={t('Add {{name}}', { name: data.name })}
      statement={t('The dapp asks to add this network to the wallet.')}
      confirmLabel={t('Add network')}
      onConfirm={() => respond()}
    >
      <ConfirmationSection title={t('Network')}>
        <ConfirmationRow label={t('Name')} value={data.name} />
        <Separator />
        <ConfirmationRow label={t('Type')} value={data.network} />
        <Separator />
        <ConfirmationRow label={t('Backend')} value={data.backendUrl} isMono />
        {data.explorerUrl !== undefined && (
          <>
            <Separator />
            <ConfirmationRow label={t('Explorer')} value={data.explorerUrl} isMono />
          </>
        )}
      </ConfirmationSection>
      <ConfirmationNote tone='warning'>{backendNote}</ConfirmationNote>
    </ConfirmationPage>
  )
}
