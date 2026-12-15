import type { LightningInvoice } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { QrSharePanel } from '@/app-screens/app/screens/Home/components/QrSharePanel'

type Props = {
  invoice: Pick<LightningInvoice, 'qrText' | 'shareText'>
}

/**
 * An invoice to be paid: its QR code (the denser uppercased form), its text,
 * and ways to pass it on. The caller shows it only while the invoice is unpaid.
 */
export function InvoiceQr({ invoice }: Props) {
  const { t } = useTranslation()

  return (
    <QrSharePanel
      value={invoice.shareText}
      qrValue={invoice.qrText}
      qrLabel={t('QR code of this invoice')}
      copyLabel={t('Copy invoice')}
      copiedMessage={t('Invoice copied')}
      shareFailedMessage={t("Couldn't share the invoice.")}
      isLong
    />
  )
}
