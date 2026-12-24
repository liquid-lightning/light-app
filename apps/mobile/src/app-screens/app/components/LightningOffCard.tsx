import { Button, Card } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { CustodySheet } from './CustodySheet'

type Props = {
  title: string
  /** The coin Lightning would move. */
  symbol: string
  /** Opens the page's `TurnOnLightningSheet`. */
  onTurnOn: () => void
}

/** Lightning offered and not turned on: what it is, who holds it, and the way on. */
export function LightningOffCard({ title, symbol, onTurnOn }: Props) {
  const { t } = useTranslation()
  const [isCustodyOpen, setIsCustodyOpen] = useState(false)

  return (
    <Card className='gap-4'>
      <View className='gap-1.5'>
        <View className='flex-row items-center gap-2'>
          <UiLucideIcon as={ZapIcon} size={18} className='text-muted' fill='currentColor' />
          <UiText variant='title-medium' className='flex-1'>
            {title}
          </UiText>
        </View>
        <UiText variant='body-medium' className='text-muted'>
          {t(
            'Send and receive {{symbol}} instantly. The service holds your Lightning balance, and its operator can spend it.',
            { symbol },
          )}
        </UiText>
      </View>
      <View className='flex-row gap-2'>
        <Button variant='tertiary' size='sm' onPress={onTurnOn}>
          {t('Turn on')}
        </Button>
        <Button variant='tertiary' size='sm' onPress={() => setIsCustodyOpen(true)}>
          {t('Custody')}
        </Button>
      </View>
      <CustodySheet isOpen={isCustodyOpen} onOpenChange={setIsCustodyOpen} />
    </Card>
  )
}
