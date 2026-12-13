import * as Clipboard from 'expo-clipboard'
import { openBrowserAsync } from 'expo-web-browser'
import { BottomSheet, Button, ListGroup } from 'heroui-native'
import { CopyIcon, ExternalLinkIcon } from 'lucide-react-native'
import type { PropsWithChildren, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'detail-sheet' })

type Props = PropsWithChildren<{
  /** The amount the transaction is about. */
  headline: string
  /** `SheetDetailRow`s. */
  rows: ReactNode
  /** `SheetCopyCard`s, after the rows. */
  copies: ReactNode
}>

/**
 * The details of one transaction, inside a `BottomSheet` its list owns. The
 * children are the sheet's actions, last.
 */
export function TransactionSheetContent({ headline, rows, copies, children }: Props) {
  const { t } = useTranslation()

  return (
    <BottomSheet.Content>
      <BottomSheet.Header>
        <BottomSheet.Title>{t('Transaction')}</BottomSheet.Title>
      </BottomSheet.Header>
      <BottomSheet.Body className='gap-4'>
        <UiText variant='headline-small' className='text-center' numberOfLines={1}>
          {headline}
        </UiText>
        <ListGroup>{rows}</ListGroup>
        {copies}
        {children}
      </BottomSheet.Body>
    </BottomSheet.Content>
  )
}

type RowProps = PropsWithChildren<{
  label: string
  /** Plain text; `children` render instead, for anything richer. */
  value?: string
}>

/** One labelled fact in a details sheet, inside a `ListGroup`. */
export function SheetDetailRow({ label, value, children }: RowProps) {
  return (
    <ListGroup.Item>
      <ListGroup.ItemContent>
        <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix className='max-w-2/3'>
        {value !== undefined && (
          <ListGroup.ItemTitle numberOfLines={1}>{value}</ListGroup.ItemTitle>
        )}
        {children}
      </ListGroup.ItemSuffix>
    </ListGroup.Item>
  )
}

/** Opens a block explorer page in the in-app browser. */
export function SheetExplorerButton({ label, url }: { label: string; url: string }) {
  const open = () => {
    openBrowserAsync(url).catch((error: unknown) => {
      log.error('Opening the explorer failed', error)
    })
  }

  return (
    <Button variant='outline' onPress={open}>
      <Button.Label>{label}</Button.Label>
      <UiLucideIcon as={ExternalLinkIcon} size={16} className='text-foreground' />
    </Button>
  )
}

type CopyProps = {
  label: string
  value: string
  /** Shown once copied. */
  copiedMessage: string
  note?: string
}

/** An identifier the user may need elsewhere; pressing it copies it. */
export function SheetCopyCard({ label, value, copiedMessage, note }: CopyProps) {
  const { t } = useTranslation()

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(value)

      void emitter.emit('success', { message: copiedMessage })
    } catch {
      void emitter.emit('error', { message: t("Couldn't copy to the clipboard.") })
    }
  }

  return (
    <View className='gap-1'>
      <ListGroup>
        <ListGroup.Item onPress={copy} accessibilityRole='button' accessibilityHint={t('Copy')}>
          <ListGroup.ItemContent>
            <ListGroup.ItemDescription>{label}</ListGroup.ItemDescription>
            <ListGroup.ItemTitle selectable>{value}</ListGroup.ItemTitle>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix>
            <UiLucideIcon as={CopyIcon} size={18} className='text-muted' />
          </ListGroup.ItemSuffix>
        </ListGroup.Item>
      </ListGroup>
      {note && (
        <UiText variant='caption2' className='text-muted px-1'>
          {note}
        </UiText>
      )}
    </View>
  )
}
