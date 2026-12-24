import {
  type ConfirmationOutcome,
  type ConfirmationRequest,
  WALLET_RPC_ERROR_REASONS,
} from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'

import { appStory } from '@/storybook/app-story'
import { showConfirmation } from '@/storybook/fixtures/confirmation'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import { manyAccountsFixture, seedHoldings, seedSelection } from '@/storybook/fixtures/wallet'

import {
  bitcoinAddressesRequest,
  bitcoinSendRequest,
  bitcoinSignMessageRequest,
  bitcoinSignPsbtRequest,
  connectRequest,
  contractRequest,
  identityPublicKeyRequest,
  identitySharedKeyRequest,
  impersonatingConnectRequest,
  impersonatingSendRequest,
  lightningReceipt,
  lightningSignMessageRequest,
  mainnetSendRequest,
  makeInvoiceRequest,
  manyAccountsConnectRequest,
  multichainConnectRequest,
  payInvoiceRequest,
  readBalanceRequest,
  sameTickerSendRequest,
  sendRequest,
  sentReceipt,
  signedReceipt,
  signIdentityRequest,
  signMessageRequest,
  signPsetRequest,
  swapDappFixture,
  unreadableContractRequest,
} from './fixtures'

export default {} satisfies Meta

const ID = 'confirmation'

const page = (
  active: Parameters<typeof showConfirmation>[0],
  selection?: Parameters<typeof seedSelection>[1],
) =>
  appStory({
    route: '/dapp-request',
    cache: client => {
      seedSelection(client, selection)
      seedHoldings(client)
      seedLightningOn(client)
    },
    device: () => showConfirmation(active),
  })

const review = (request: ConfirmationRequest) => page({ id: ID, stage: 'review', request })

/** With accounts of several recovery phrases on the device. */
const reviewOfSeveral = (request: ConfirmationRequest) =>
  page({ id: ID, stage: 'review', request }, { accounts: manyAccountsFixture })

const ended = (request: ConfirmationRequest, outcome: ConfirmationOutcome) =>
  page({ id: ID, stage: 'outcome', request, outcome })

export const Preparing = page({ id: ID, stage: 'preparing', requester: swapDappFixture })

export const Connect = review(connectRequest)

/** More accounts than fit: the chosen ones, and a sheet to choose from. */
export const ConnectManyAccounts = reviewOfSeveral(manyAccountsConnectRequest)

export const ConnectTwoNetworks = review(multichainConnectRequest)

/** Not the site it claims to be: the warning first, Reject as the main button. */
export const ConnectImpersonating = review(impersonatingConnectRequest)

/** On a test network: the dashed chip. */
export const Send = review(sendRequest)

/** On the main network, a token with USDt's ticker that is not USDt. */
export const SendSameTicker = review(sameTickerSendRequest)

/** Real coins, while Home shows the test networks. */
export const SendMainnet = review(mainnetSendRequest)

/** The account named with its phrase. */
export const SendSeveralPhrases = reviewOfSeveral(sendRequest)

export const SendImpersonating = review(impersonatingSendRequest)

/** Approved, and still completing. */
export const Sending = page({ id: ID, stage: 'completing', request: sendRequest })

export const SignTransaction = review(signPsetRequest)

export const ContractAction = review(contractRequest)

export const ContractUnreadable = review(unreadableContractRequest)

export const SignMessage = review(signMessageRequest)

export const SignIdentity = review(signIdentityRequest)

export const IdentityPublicKey = review(identityPublicKeyRequest)

export const IdentitySharedKey = review(identitySharedKeyRequest)

export const ReadBalance = review(readBalanceRequest)

export const BitcoinSend = review(bitcoinSendRequest)

export const BitcoinSignTransaction = review(bitcoinSignPsbtRequest)

export const BitcoinSignMessage = review(bitcoinSignMessageRequest)

export const BitcoinAddresses = review(bitcoinAddressesRequest)

export const PayInvoice = review(payInvoiceRequest)

export const MakeInvoice = review(makeInvoiceRequest)

export const LightningSignMessage = review(lightningSignMessageRequest)

export const Sent = ended(sendRequest, { receipt: sentReceipt })

export const SignedAndReturned = ended(signPsetRequest, { receipt: signedReceipt })

export const InvoicePaid = ended(payInvoiceRequest, { receipt: lightningReceipt('complete') })

export const InvoiceInProgress = ended(payInvoiceRequest, { receipt: lightningReceipt('pending') })

export const Failed = ended(signPsetRequest, {
  error: 'Signing failed',
  reason: WALLET_RPC_ERROR_REASONS.WALLET_PSBT_SIGNING_FAILED,
})
