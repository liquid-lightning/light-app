import { useTranslation } from 'react-i18next'

import { MoneyHeadSkeleton } from '@/common/MoneyHead'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** The transaction's page while its transaction is read: the head, the facts and the explorer link. */
export function TransactionSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading the transaction')}>
      <MoneyHeadSkeleton hasStatus />
      <UiSkeleton.List rows={3} hasSeparators />
      <UiSkeleton.Line className='w-32 self-center' />
    </UiSkeleton>
  )
}
