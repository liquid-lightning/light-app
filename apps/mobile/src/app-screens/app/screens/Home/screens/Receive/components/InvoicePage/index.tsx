import type { Holding, LightningInvoice, LightningScope, Msat } from '@repo/wallet-core'
import { useState } from 'react'

import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'

import { CreatedInvoice } from './components/CreatedInvoice'
import { InvoiceForm } from './components/InvoiceForm'

type Props = {
  /** The account and network whose node receives. */
  scope: LightningScope
  holding: Holding
  /** The most the asset's channels can take in now. */
  canReceive: Msat
}

/** Receives over Lightning: creates an invoice, then follows it until it is paid or expires. */
export function InvoicePage({ scope, holding, canReceive }: Props) {
  const [created, setCreated] = useState<LightningInvoice | null>(null)
  const asset = displayAssetOf(holding)

  if (created) {
    return (
      <CreatedInvoice
        scope={scope}
        created={created}
        asset={asset}
        onNew={() => setCreated(null)}
      />
    )
  }

  return <InvoiceForm scope={scope} asset={asset} canReceive={canReceive} onCreated={setCreated} />
}
