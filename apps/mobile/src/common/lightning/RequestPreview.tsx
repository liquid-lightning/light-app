import type { PayableRequest } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { useActivityDates } from '@/common/use-activity-dates'
import { shortId } from '@/helpers/formatters'

type Props = {
  request: PayableRequest
  /** The asset the request is priced in: the native asset but for an asset invoice. */
  requestAsset: LightningDisplayAsset
  /** False where the page's head already shows the amount. */
  showsAmount?: boolean
  /** "Amount" unless the page pays another one than the request's. */
  amountLabel?: string
  isExpired?: boolean
  /** The network it is paid on, where the page does not say. */
  network?: string
}

// light-app shortens a node id to its ends (`Format.kt` shortId).
const SHORT_ID_KEEP = 10

/** What a pasted request asks for, as the node decoded it (light-app's decode preview). */
export function RequestPreview({
  request,
  requestAsset,
  showsAmount = true,
  amountLabel,
  isExpired = false,
  network,
}: Props) {
  const { t } = useTranslation()
  const amountTitle = amountLabel ?? t('Amount')
  const { format } = useMsatFormat()
  const dates = useActivityDates()

  const amountText = (amount: string | null) =>
    amount === null ? t('Any amount') : format(amount, requestAsset, { hideable: false })

  const networkRow = network !== undefined && <DetailRow label={t('Network')} value={network} />

  switch (request.kind) {
    case 'bolt11':
      return (
        <DetailList>
          {showsAmount && <DetailRow label={amountTitle} value={amountText(request.amount)} />}
          <DetailRow label={t('Description')} value={request.description ?? '—'} />
          {networkRow}
          <DetailRow label={t('Payee')} value={shortId(request.payee, SHORT_ID_KEEP)} />
          <DetailRow
            label={isExpired ? t('Expired') : t('Expires')}
            value={request.expiresAt === null ? '—' : dates.date(request.expiresAt)}
          />
        </DetailList>
      )
    case 'bolt12':
      return (
        <DetailList>
          <DetailRow
            label={t('Type')}
            value={request.what === 'offer' ? t('Offer') : t('BOLT12 invoice')}
          />
          {showsAmount && <DetailRow label={amountTitle} value={amountText(request.amount)} />}
          <DetailRow label={t('Description')} value={request.description ?? '—'} />
          {networkRow}
          {request.issuer !== null && <DetailRow label={t('Issuer')} value={request.issuer} />}
        </DetailList>
      )
    case 'asset-invoice':
      return (
        <DetailList>
          {showsAmount && <DetailRow label={t('Invoice')} value={amountText(request.amount)} />}
          <DetailRow label={t('Asset')} value={requestAsset.name} />
          {networkRow}
        </DetailList>
      )
  }
}
