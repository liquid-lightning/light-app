import { BottomSheet, ListGroup } from 'heroui-native'
import type { PropsWithChildren, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { UiText } from '@/ui/UiText'

type Props = PropsWithChildren<{
  /** The amount the transaction is about. */
  headline: string
  /** `DetailRow`s. */
  rows: ReactNode
  /** `CopyCard`s, after the rows. */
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
