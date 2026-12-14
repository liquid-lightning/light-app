import { Alert, ListGroup } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { cn } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiCollapsible, UiCollapsibleContent, UiCollapsibleTrigger } from '@/ui/UiCollapsible'
import { UiText } from '@/ui/UiText'

/** A titled group of a request's facts; its rows sit in one list card. */
export function ConfirmationSection({
  title,
  aside,
  children,
}: {
  title: string
  /** Shown right of the title; a string reads as a muted value. */
  aside?: ReactNode
  /** `ConfirmationRow`s or other `ListGroup` items; without them, only the title row shows. */
  children?: ReactNode
}) {
  return (
    <View className='gap-2'>
      <View className='flex-row items-center justify-between gap-3 px-1'>
        <UiText variant='label-medium' className='text-muted uppercase'>
          {title}
        </UiText>
        {typeof aside === 'string' && (
          <UiText variant='body-medium' className='text-muted'>
            {aside}
          </UiText>
        )}
        {aside !== undefined && typeof aside !== 'string' && aside}
      </View>
      {children !== undefined && <ListGroup>{children}</ListGroup>}
    </View>
  )
}

/** One labelled fact; `isMono` shows identifiers and raw data so every character can be checked. */
export function ConfirmationRow({
  label,
  value,
  isMono = false,
}: {
  label: string
  value: string
  isMono?: boolean
}) {
  return (
    <ListGroup.Item>
      <ListGroup.ItemContent>
        <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
        <ListGroup.ItemTitle selectable className={cn(isMono && 'font-mono text-sm')}>
          {value}
        </ListGroup.ItemTitle>
      </ListGroup.ItemContent>
    </ListGroup.Item>
  )
}

/** The request's finer details, open at first and folded on demand. */
export function ConfirmationDetails({
  summary,
  children,
}: {
  /** Shown right of the "Details" heading, as a count of what is inside. */
  summary?: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <UiCollapsible open={isOpen} onOpenChange={setIsOpen} className='gap-3'>
      <UiCollapsibleTrigger asChild>
        <Pressable
          className='flex-row items-center gap-2 px-1 py-0.5'
          accessibilityRole='button'
          accessibilityState={{ expanded: isOpen }}
        >
          <UiText variant='label-medium' className='text-muted flex-1 uppercase'>
            {t('Details')}
          </UiText>
          {summary !== undefined && (
            <UiText variant='body-small' className='text-muted'>
              {summary}
            </UiText>
          )}
          <UiLucideIcon
            as={ChevronDownIcon}
            size={14}
            className={cn('text-muted', isOpen && 'rotate-180')}
          />
        </Pressable>
      </UiCollapsibleTrigger>
      <UiCollapsibleContent className='gap-3'>{children}</UiCollapsibleContent>
    </UiCollapsible>
  )
}

const NOTE_STATUS = {
  info: 'accent',
  warning: 'warning',
} as const satisfies Record<string, ComponentProps<typeof Alert>['status']>

/** A caution or hint about the request, between its facts. */
export function ConfirmationNote({
  tone,
  children,
}: {
  tone: keyof typeof NOTE_STATUS
  children: ReactNode
}) {
  return (
    <Alert status={NOTE_STATUS[tone]}>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Description>{children}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}

/** Marks text the dapp wrote, as opposed to what the wallet worked out itself. */
export function DappProvided({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()

  return (
    <UiText variant='body-small' className='text-accent'>
      {children ?? t('Provided by the dapp')}
    </UiText>
  )
}
