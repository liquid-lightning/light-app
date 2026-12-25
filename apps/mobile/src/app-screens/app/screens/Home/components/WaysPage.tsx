import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

/** One way the money can go. */
export type Way = {
  icon: LucideIcon
  title: string
  description: string
  /** Null while there is nothing to move that way. */
  href: Href | null
  /** Lightning that can take the payment now. */
  isActive?: boolean
}

type Props = {
  title: string
  description: string
  ways: readonly Way[]
}

/** The step that asks which way money goes, when there is more than one: each leads to its page. */
export function WaysPage({ title, description, ways }: Props) {
  return (
    <UiPage className='gap-5'>
      <View className='gap-1.5'>
        <UiText variant='headline-small'>{title}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {description}
        </UiText>
      </View>
      <ListGroup>
        {ways.map((way, index) => (
          <Fragment key={way.title}>
            {index > 0 && <Separator />}
            <WayRow {...way} />
          </Fragment>
        ))}
      </ListGroup>
    </UiPage>
  )
}

function WayRow({ icon, title, description, href, isActive = false }: Way) {
  const row = (
    <UiListGroupPressableItem
      role='link'
      accessibilityLabel={`${title}, ${description}`}
      isDisabled={href === null}
      itemClassName={cn(href === null && 'opacity-50')}
    >
      <ListGroup.ItemPrefix>
        <UiDebossIcon icon={icon} tone={isActive ? 'accent' : 'foreground'} isFilled={isActive} />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      {href !== null && <ListGroup.ItemSuffix />}
    </UiListGroupPressableItem>
  )

  if (href === null) return row

  return (
    <Link href={href} push asChild>
      {row}
    </Link>
  )
}
