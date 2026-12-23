import { useTranslation } from 'react-i18next'

import { LightningScreen } from '@/app-screens/app/components/LightningScreen'

import { NativeAssetLoader } from '../components/NativeAssetLoader'
import { InvoiceParametersForm } from './components/InvoiceParametersForm'

/** An invoice with the node's own parameters, which Receive leaves out. */
export default function CustomInvoice() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Invoice with parameters')}>
      <NativeAssetLoader>{native => <InvoiceParametersForm native={native} />}</NativeAssetLoader>
    </LightningScreen>
  )
}
