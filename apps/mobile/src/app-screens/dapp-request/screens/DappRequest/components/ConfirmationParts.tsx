import { Alert, Chip, ListGroup } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import UiAccordionSection from '@/ui/UiAccordion/section'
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
        {(() => {
          if (typeof aside !== 'string') return aside

          return (
            <UiText variant='body-medium' className='text-muted'>
              {aside}
            </UiText>
          )
        })()}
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

  return (
    <UiAccordionSection defaultOpen>
      <UiAccordionSection.Trigger variant='label' title={t('Details')} summary={summary} />
      <UiAccordionSection.Content className='gap-3'>{children}</UiAccordionSection.Content>
    </UiAccordionSection>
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

/** Marks what the dapp supplied, as opposed to what the wallet worked out itself. */
export function DappProvided({ children, className }: { children?: string; className?: string }) {
  const { t } = useTranslation()

  return (
    <Chip size='sm' variant='soft' color='accent' className={className}>
      {children ?? t('Provided by the dapp')}
    </Chip>
  )
}
