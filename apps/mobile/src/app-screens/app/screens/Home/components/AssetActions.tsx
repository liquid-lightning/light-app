import type { ChainId, Holding } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon, type LucideIcon } from 'lucide-react-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAssetActions } from '@/app-screens/app/screens/Home/hooks/use-asset-actions'
import { cn } from '@/theme/utils'
import UiButtonForeground from '@/ui/UiButton/foreground'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** The capsule's outline: its buttons fill it edge to edge. */
function Capsule({ children }: { children: ReactNode }) {
  return (
    <View
      className='bg-foreground flex-row items-center overflow-hidden rounded-full'
      style={{ borderCurve: 'continuous' }}
    >
      {children}
    </View>
  )
}

/** The hairline between two of its buttons. */
function CapsuleDivider() {
  return <View className='bg-background/25 h-6 w-px' />
}

type LabelProps = {
  icon: LucideIcon
  label: string
  /** Its button is disabled: the label fades, the capsule stays one piece. */
  isDimmed?: boolean
}

function CapsuleLabel({ icon, label, isDimmed = false }: LabelProps) {
  const dimmed = isDimmed && 'opacity-40'

  return (
    <>
      <UiLucideIcon as={icon} size={18} className={cn('text-background', dimmed)} />
      <Button.Label numberOfLines={1} className={cn(dimmed)}>
        {label}
      </Button.Label>
    </>
  )
}

/**
 * The actions of a network not read yet, which may take a while or keep failing: nothing to send
 * is known, while its address is, so it can already receive.
 */
export function UnreadNetworkActions({ chainId }: { chainId: ChainId }) {
  const { t } = useTranslation()

  return (
    <Capsule>
      <UiButtonForeground
        size='lg'
        className='disabled:bg-foreground flex-1 rounded-none'
        isDisabled
      >
        <CapsuleLabel icon={ArrowUpRightIcon} label={t('Send')} isDimmed />
      </UiButtonForeground>
      <CapsuleDivider />
      <Link href={{ pathname: '/receive', params: { chainId } }} asChild>
        <UiButtonForeground size='lg' className='flex-1 rounded-none'>
          <CapsuleLabel icon={ArrowDownLeftIcon} label={t('Receive')} />
        </UiButtonForeground>
      </Link>
    </Capsule>
  )
}

/**
 * A holding's Send and Receive as one ink capsule split in two: two foreground buttons
 * side by side in one pill, so it inverts with the theme (ink by day, white at night). Its
 * Lightning moves live on its Lightning page.
 */
export function AssetActions({ holding }: { holding: Holding }) {
  const actionsOf = useAssetActions()
  const primary = actionsOf(holding).filter(action => action.isPrimary)

  return (
    <Capsule>
      {primary.map((action, index) => (
        <Fragment key={action.id}>
          {index > 0 && <CapsuleDivider />}
          <Link href={action.href} asChild>
            <UiButtonForeground size='lg' className='flex-1 rounded-none'>
              <CapsuleLabel icon={action.icon} label={action.label} />
            </UiButtonForeground>
          </Link>
        </Fragment>
      ))}
    </Capsule>
  )
}
