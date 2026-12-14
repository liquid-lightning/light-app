import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { cn } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

/** One asset's change, already formatted for display. */
export type AssetBalanceChange = {
  id: string
  /** The asset's symbol, or its shortened id when unlisted. */
  label: string
  /** What the row pays for, or why the asset reads oddly. */
  note?: string
  /** Signed, `−`/`+` first. */
  amount: string
}

type Props = {
  changes: readonly AssetBalanceChange[]
  /** The heading; "Balance changes" when omitted. */
  title?: string
}

/** What a transaction does to the balances, one row per asset; "None" when nothing changes. */
export function AssetBalanceChanges({ changes, title }: Props) {
  const { t } = useTranslation()

  return (
    <View className='gap-2'>
      <View className='flex-row items-center justify-between gap-2'>
        <UiText variant='title-small'>{title ?? t('Balance changes')}</UiText>
        {changes.length === 0 && (
          <UiText variant='body-medium' className='text-muted'>
            {t('None')}
          </UiText>
        )}
      </View>
      {changes.length > 0 && (
        <ListGroup>
          {changes.map((change, index) => (
            <Fragment key={change.id}>
              {index > 0 && <Separator />}
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiAvatarInitial size='sm' name={change.label} />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>{change.label}</ListGroup.ItemTitle>
                  {change.note !== undefined && (
                    <ListGroup.ItemDescription>{change.note}</ListGroup.ItemDescription>
                  )}
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix>
                  <UiText
                    variant='body-medium'
                    className={cn(change.amount.startsWith('+') && 'text-success')}
                  >
                    {change.amount}
                  </UiText>
                </ListGroup.ItemSuffix>
              </ListGroup.Item>
            </Fragment>
          ))}
        </ListGroup>
      )}
    </View>
  )
}
