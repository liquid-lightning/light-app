import type { ChainFamilyModels } from '@repo/wallet-core'
import { Alert } from 'heroui-native'
import { useTranslation } from 'react-i18next'

type Props = { details: ChainFamilyModels['liquid']['recipientDetails'] }

/** An explicit address shows everyone the amount and asset, so it is warned about. */
export function LiquidRecipientDetails({ details }: Props) {
  const { t } = useTranslation()

  if (details.confidential) return null

  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Description>
          {t(
            'This address is explicit. Anyone can see the amount and asset of this transfer on the Liquid network.',
          )}
        </Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
