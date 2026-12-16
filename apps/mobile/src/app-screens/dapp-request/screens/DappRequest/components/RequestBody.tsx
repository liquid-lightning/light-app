import {
  type ConfirmationRequest,
  isBitcoinGetAccountAddressesConfirmationData,
  isBitcoinSendTransferConfirmationData,
  isBitcoinSignMessageConfirmationData,
  isBitcoinSignPsbtConfirmationData,
  isDappConnectConfirmationData,
  isIdentityPublicKeyConfirmationData,
  isIdentitySharedKeyConfirmationData,
  isLightningMakeInvoiceConfirmationData,
  isLightningPayInvoiceConfirmationData,
  isLightningSignMessageConfirmationData,
  isSendTransferConfirmationData,
  isSignIdentityConfirmationData,
  isSignMessageConfirmationData,
  isProcessCtConfirmationData,
  PROCESS_CT_CONFIRMATION_KIND,
  isSignPsetConfirmationData,
} from '@repo/wallet-core'

import { BitcoinGetAccountAddressesRequest } from './requests/BitcoinGetAccountAddressesRequest'
import { BitcoinSendTransferRequest } from './requests/BitcoinSendTransferRequest'
import { BitcoinSignMessageRequest } from './requests/BitcoinSignMessageRequest'
import { BitcoinSignPsbtRequest } from './requests/BitcoinSignPsbtRequest'
import { DappConnectRequest } from './requests/DappConnectRequest'
import { DefaultRequest } from './requests/DefaultRequest'
import { IdentityPublicKeyRequest } from './requests/IdentityPublicKeyRequest'
import { IdentitySharedKeyRequest } from './requests/IdentitySharedKeyRequest'
import { LightningMakeInvoiceRequest } from './requests/LightningMakeInvoiceRequest'
import { LightningPayInvoiceRequest } from './requests/LightningPayInvoiceRequest'
import { LightningSignMessageRequest } from './requests/LightningSignMessageRequest'
import { ProcessCtRequest } from './requests/ProcessCtRequest'
import { ProcessCtUnreadable } from './requests/ProcessCtUnreadable'
import { SendTransferRequest } from './requests/SendTransferRequest'
import { SignIdentityRequest } from './requests/SignIdentityRequest'
import { SignMessageRequest } from './requests/SignMessageRequest'
import { SignPsetRequest } from './requests/SignPsetRequest'

type Props = { id: string; request: ConfirmationRequest }

/** The page of a request under review, chosen by the kind of its data; any other kind gets the default page. */
export function RequestBody({ id, request }: Props) {
  const { data } = request

  if (isDappConnectConfirmationData(data)) {
    return <DappConnectRequest id={id} request={request} data={data} />
  }
  if (isSignPsetConfirmationData(data)) {
    return <SignPsetRequest id={id} request={request} data={data} />
  }
  if (isProcessCtConfirmationData(data)) {
    return <ProcessCtRequest id={id} request={request} data={data} />
  }
  // A contract action the wallet cannot read is never confirmed through another page.
  if (
    typeof data === 'object' &&
    data !== null &&
    'kind' in data &&
    data.kind === PROCESS_CT_CONFIRMATION_KIND
  ) {
    const network = 'network' in data && typeof data.network === 'string' ? data.network : undefined

    return <ProcessCtUnreadable request={request} network={network} />
  }
  if (isSendTransferConfirmationData(data)) {
    return <SendTransferRequest id={id} request={request} data={data} />
  }
  if (isSignMessageConfirmationData(data)) {
    return <SignMessageRequest id={id} request={request} data={data} />
  }
  if (isSignIdentityConfirmationData(data)) {
    return <SignIdentityRequest id={id} request={request} data={data} />
  }
  if (isIdentityPublicKeyConfirmationData(data)) {
    return <IdentityPublicKeyRequest id={id} request={request} data={data} />
  }
  if (isIdentitySharedKeyConfirmationData(data)) {
    return <IdentitySharedKeyRequest id={id} request={request} data={data} />
  }
  if (isBitcoinGetAccountAddressesConfirmationData(data)) {
    return <BitcoinGetAccountAddressesRequest id={id} request={request} data={data} />
  }
  if (isBitcoinSignMessageConfirmationData(data)) {
    return <BitcoinSignMessageRequest id={id} request={request} data={data} />
  }
  if (isBitcoinSignPsbtConfirmationData(data)) {
    return <BitcoinSignPsbtRequest id={id} request={request} data={data} />
  }
  if (isBitcoinSendTransferConfirmationData(data)) {
    return <BitcoinSendTransferRequest id={id} request={request} data={data} />
  }
  if (isLightningPayInvoiceConfirmationData(data)) {
    return <LightningPayInvoiceRequest id={id} request={request} data={data} />
  }
  if (isLightningMakeInvoiceConfirmationData(data)) {
    return <LightningMakeInvoiceRequest id={id} request={request} data={data} />
  }
  if (isLightningSignMessageConfirmationData(data)) {
    return <LightningSignMessageRequest id={id} request={request} data={data} />
  }

  return <DefaultRequest id={id} request={request} />
}
