import { useTranslation } from 'react-i18next'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { NativeAssetLoader } from '../components/NativeAssetLoader'
import { InvoiceParametersForm } from './components/InvoiceParametersForm'

/** An invoice with the node's own parameters, which Receive leaves out. */
export default function CustomInvoice() {
  const { t } = useTranslation()

  return (
    <AdvancedScreen title={t('Invoice with parameters')}>
      <NativeAssetLoader>{native => <InvoiceParametersForm native={native} />}</NativeAssetLoader>
    </AdvancedScreen>
  )
}
