import type { ChainRecord } from '@repo/wallet-core'
import { Card } from 'heroui-native'
import { TriangleExclamationPointIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type Props = { chain: ChainRecord }

/**
 * A network's slide when its wallet sync failed with nothing read yet: the network, and that the
 * sync goes on (the holdings read again sooner while a source failed).
 */
export function ErrorSlide({ chain }: Props) {
  const { t } = useTranslation()

  return (
    <Card className='flex-1'>
      <Card.Header className='flex-row items-center gap-3'>
        <UiAvatarInitial size='sm' name={chain.name} />
        <Card.Title className='flex-1' numberOfLines={1}>
          {chain.name}
        </Card.Title>
      </Card.Header>
      <Card.Body className='pt-3'>
        <View accessibilityRole='alert' className='flex-row items-start gap-2'>
          <UiLucideIcon as={TriangleExclamationPointIcon} size={20} className='text-warning' />
          <UiText variant='body-medium' className='text-muted flex-1' numberOfLines={2}>
            {t("Couldn't sync {{network}}. Retrying…", { network: chain.name })}
          </UiText>
        </View>
      </Card.Body>
    </Card>
  )
}
