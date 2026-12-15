import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ConfirmationSection,
  DappProvided,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import type { ShownAsset } from '@/app-screens/dapp-request/screens/DappRequest/components/use-known-asset'
import { UiText } from '@/ui/UiText'

/** One input, output, or asset of a transaction, in its details. */
export type DetailsRow = {
  id: string
  /** Its position, counted from 1. */
  index?: number
  label: string
  /** The row comes from the dapp, not from this account. */
  isProvidedByDapp?: boolean
  note?: string
  /** The note is the dapp's words, marked as such. */
  isNoteByDapp?: boolean
  /** Shown in full, over as many lines as it takes, so every character can be checked. */
  address?: string
  value?: string
}

/** A titled group of detail rows. */
export function DetailsGroup({ title, rows }: { title: string; rows: readonly DetailsRow[] }) {
  return (
    <ConfirmationSection title={title}>
      {rows.map((row, position) => (
        <Fragment key={row.id}>
          {position > 0 && <Separator />}
          <ListGroup.Item>
            {row.index !== undefined && (
              <ListGroup.ItemPrefix>
                <UiText variant='caption2' className='text-muted font-mono'>
                  {row.index}
                </UiText>
              </ListGroup.ItemPrefix>
            )}
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{row.label}</ListGroup.ItemTitle>
              {row.isProvidedByDapp && <DappProvided className='mt-1 self-start' />}
              {row.note !== undefined && row.isNoteByDapp && (
                <UiText variant='body-small' className='text-accent'>
                  {row.note}
                </UiText>
              )}
              {row.note !== undefined && !row.isNoteByDapp && (
                <UiText variant='caption2' className='text-muted font-mono' numberOfLines={1}>
                  {row.note}
                </UiText>
              )}
              {row.address !== undefined && (
                <UiText variant='caption2' className='text-muted font-mono' selectable>
                  {row.address}
                </UiText>
              )}
            </ListGroup.ItemContent>
            {row.value !== undefined && (
              <ListGroup.ItemSuffix>
                <UiText variant='caption1' className='font-mono'>
                  {row.value}
                </UiText>
              </ListGroup.ItemSuffix>
            )}
          </ListGroup.Item>
        </Fragment>
      ))}
    </ConfirmationSection>
  )
}

/** Every asset a confirmation names, once each, with its full id. */
export function AssetsSection({ assets }: { assets: readonly ShownAsset[] }) {
  const { t } = useTranslation()
  const unique = [...new Map(assets.map(asset => [asset.id, asset])).values()]

  return (
    <DetailsGroup
      title={t('Assets')}
      rows={unique.map(asset => ({
        id: asset.id,
        label: asset.ticker ?? t('Unknown asset'),
        address: asset.id,
      }))}
    />
  )
}
