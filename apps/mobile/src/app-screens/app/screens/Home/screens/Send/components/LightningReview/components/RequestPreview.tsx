import type { PayableRequest } from '@repo/wallet-core'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { SheetDetailRow } from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useActivityDates } from '@/app-screens/app/screens/Home/hooks/use-activity-dates'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { shortId } from '@/helpers/formatters'

type Props = {
  request: PayableRequest
  /** The asset the request is priced in: the native asset but for an asset invoice. */
  requestAsset: LightningDisplayAsset
}

// light-app shortens a node id to its ends (`Format.kt` shortId).
const SHORT_ID_KEEP = 10

/** What a pasted request asks for, as the node decoded it (light-app's decode preview). */
export function RequestPreview({ request, requestAsset }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const amountText = (amount: string | null) =>
    amount === null ? t('Any amount') : format(amount, requestAsset)

  return (
    <ListGroup>
      {(() => {
        switch (request.kind) {
          case 'bolt11':
            return (
              <>
                <SheetDetailRow label={t('Amount')} value={amountText(request.amount)} />
                <SheetDetailRow label={t('Description')} value={request.description ?? '—'} />
                <SheetDetailRow label={t('Payee')} value={shortId(request.payee, SHORT_ID_KEEP)} />
                <SheetDetailRow
                  label={t('Expires')}
                  value={request.expiresAt === null ? '—' : dates.date(request.expiresAt)}
                />
              </>
            )
          case 'bolt12':
            return (
              <>
                <SheetDetailRow
                  label={t('Type')}
                  value={request.what === 'offer' ? t('Offer') : t('BOLT12 invoice')}
                />
                <SheetDetailRow label={t('Amount')} value={amountText(request.amount)} />
                <SheetDetailRow label={t('Description')} value={request.description ?? '—'} />
                {request.issuer !== null && (
                  <SheetDetailRow label={t('Issuer')} value={request.issuer} />
                )}
              </>
            )
          case 'asset-invoice':
            return (
              <>
                <SheetDetailRow label={t('Invoice')} value={format(request.amount, requestAsset)} />
                <SheetDetailRow label={t('Asset')} value={requestAsset.name} />
              </>
            )
        }
      })()}
    </ListGroup>
  )
}
