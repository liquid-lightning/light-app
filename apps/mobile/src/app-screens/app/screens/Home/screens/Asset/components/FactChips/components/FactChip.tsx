import { Popover, PressableFeedback, Surface } from 'heroui-native'
import { InfoIcon, type LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

// The pill is a full touch target; its mark is pressed into it, a step inside its height.
const HEIGHT = 44
const MARK_SIZE = 34
const MARK_ICON_SIZE = 19

export type Fact = {
  key: string
  /** The mark's icon, and its role color (`text-success`, `text-muted`…). */
  icon: LucideIcon
  iconClassName: string
  /** The pill's word or two. */
  label: string
  /** The popover's title and its one or two sentences. */
  title: string
  description: string
  /** What the popover shows under its sentences, such as the ID to check. */
  detail?: ReactNode
  /** A dashed outline instead of a fill: a fact to keep in mind (a test network). */
  isDashed?: boolean
}

/**
 * One fact about an asset as a pill: a pressed mark, its label and an (i). A press anywhere on
 * it opens a popover under it that explains the fact.
 */
export function FactChip({ fact }: { fact: Fact }) {
  const { t } = useTranslation()

  return (
    <Popover>
      <Popover.Trigger asChild>
        <PressableFeedback
          accessibilityRole='button'
          accessibilityLabel={t('{{fact}}, more info', { fact: fact.label })}
          className='rounded-full'
        >
          <Surface
            variant={fact.isDashed ? 'transparent' : 'default'}
            className={cn(
              'flex-row items-center gap-2 rounded-full py-0 pr-2.5 pl-[5px]',
              fact.isDashed && 'border-muted border-[1.5px] border-dashed',
            )}
            style={{ height: HEIGHT }}
          >
            <FactMark fact={fact} on={fact.isDashed ? 'page' : 'raised'} />
            <UiText variant='title-small'>{fact.label}</UiText>
            <UiLucideIcon as={InfoIcon} size={18} className='text-muted' />
          </Surface>
        </PressableFeedback>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Overlay />
        <Popover.Content presentation='popover' width={300}>
          <View className='flex-row items-center gap-2.5'>
            <FactMark fact={fact} on='raised' />
            <Popover.Title className='shrink'>{fact.title}</Popover.Title>
          </View>
          <Popover.Description className='mt-2'>{fact.description}</Popover.Description>
          {fact.detail}
        </Popover.Content>
      </Popover.Portal>
    </Popover>
  )
}

function FactMark({ fact, on }: { fact: Fact; on: 'page' | 'raised' }) {
  return (
    <UiDeboss
      depth='medium'
      on={on}
      className='items-center justify-center'
      style={{ width: MARK_SIZE, height: MARK_SIZE }}
    >
      <UiLucideIcon as={fact.icon} size={MARK_ICON_SIZE} className={fact.iconClassName} />
    </UiDeboss>
  )
}
