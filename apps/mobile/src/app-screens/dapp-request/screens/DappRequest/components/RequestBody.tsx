import {
  type ConfirmationRequest,
  isDappConnectConfirmationData,
  isDappSwitchChainConfirmationData,
  isIdentityPublicKeyConfirmationData,
  isIdentitySharedKeyConfirmationData,
  isLiquidAddChainConfirmationData,
  isSendTransferConfirmationData,
  isSignIdentityConfirmationData,
  isSignMessageConfirmationData,
  isSignPsetConfirmationData,
} from '@repo/wallet-core'

import { DappConnectRequest } from './requests/DappConnectRequest'
import { DappSwitchChainRequest } from './requests/DappSwitchChainRequest'
import { DefaultRequest } from './requests/DefaultRequest'
import { IdentityPublicKeyRequest } from './requests/IdentityPublicKeyRequest'
import { IdentitySharedKeyRequest } from './requests/IdentitySharedKeyRequest'
import { LiquidAddChainRequest } from './requests/LiquidAddChainRequest'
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
  if (isLiquidAddChainConfirmationData(data)) {
    return <LiquidAddChainRequest id={id} request={request} data={data} />
  }
  if (isDappSwitchChainConfirmationData(data)) {
    return <DappSwitchChainRequest id={id} request={request} data={data} />
  }
  if (isSignPsetConfirmationData(data)) {
    return <SignPsetRequest id={id} request={request} data={data} />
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

  return <DefaultRequest id={id} request={request} />
}
