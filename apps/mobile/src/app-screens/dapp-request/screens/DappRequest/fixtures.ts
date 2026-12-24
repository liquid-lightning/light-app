import {
  BITCOIN_FEE_SPEED_BLOCKS,
  BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND,
  BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND,
  BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND,
  BITCOIN_SIGN_PSBT_CONFIRMATION_KIND,
  type BitcoinGetAccountAddressesConfirmationData,
  type BitcoinSendTransferConfirmationData,
  type BitcoinSignMessageConfirmationData,
  type BitcoinSignPsbtConfirmationData,
  type ConfirmationRequest,
  DAPP_CONNECT_CONFIRMATION_KIND,
  type DappConnectConfirmationData,
  type DappRequester,
  FEE_SPEEDS,
  IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
  IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
  type IdentityPublicKeyConfirmationData,
  type IdentitySharedKeyConfirmationData,
  LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND,
  LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND,
  LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND,
  type LightningMakeInvoiceConfirmationData,
  type LightningPayInvoiceConfirmationData,
  type LightningPaymentReceiptData,
  type LightningSignMessageConfirmationData,
  LIQUID_FEE_SPEED_BLOCKS,
  PROCESS_CT_CONFIRMATION_KIND,
  SEND_TRANSFER_CONFIRMATION_KIND,
  type SendTransferConfirmationData,
  SIGN_IDENTITY_CONFIRMATION_KIND,
  SIGN_MESSAGE_CONFIRMATION_KIND,
  SIGN_PSET_CONFIRMATION_KIND,
  type SignIdentityConfirmationData,
  type SignMessageConfirmationData,
  type SignPsetConfirmationData,
  type TransactionReceiptData,
} from '@repo/wallet-core'
import { LIQUID_MAINNET_CHAIN_ID } from '@repo/wallet-rpc'

import { assetReference } from '@/helpers/caip'
import {
  accountGroupFixture,
  bitcoinSignetFixture,
  FIXTURE_NOW,
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  listedHoldingFixture,
  manyAccountsFixture,
  secondAccountGroupFixture,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'

const lbtc = assetReference(lbtcAssetIdFixture)
const usdt = assetReference(usdtAssetIdFixture)
const axn = assetReference(listedHoldingFixture.assetId)

const account = accountGroupFixture.name
const accountGroupId = accountGroupFixture.id
const network = liquidTestnetFixture.name

const confidentialAddress =
  'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z0z676mna6kdq'
const signetAddress = 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'
const txid = 'a1f3c6e2b7d84f0e9c5a2b1d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f'
const publicKey = '02f1a8c87607f415c8f22c00593002775941dea48869ce23096af27b0cfdcc0b69'

export const swapDappFixture: DappRequester = {
  metadata: { name: 'Simplicity Swap', url: 'https://swap.example.com', icons: [] },
  verified: { origin: 'https://swap.example.com', validation: 'VALID' },
}

/** WalletConnect Verify saw it on another site than the one it claims. */
export const impersonatingDappFixture: DappRequester = {
  ...swapDappFixture,
  verified: { origin: 'https://swap-example.net', validation: 'INVALID' },
}

const onTestnet: ConfirmationRequest['chain'] = { id: liquidTestnetFixture.id, name: network }
const onMainnet: ConfirmationRequest['chain'] = { id: LIQUID_MAINNET_CHAIN_ID, name: 'Liquid' }
const onSignet: ConfirmationRequest['chain'] = {
  id: bitcoinSignetFixture.id,
  name: bitcoinSignetFixture.name,
}

const liquidRequest = (data: unknown): ConfirmationRequest => ({
  chain: onTestnet,
  data,
  requester: swapDappFixture,
})
const bitcoinRequest = (data: unknown): ConfirmationRequest => ({
  chain: onSignet,
  data,
  requester: swapDappFixture,
})

const assets = {
  [lbtc]: { decimals: 8, ticker: 'L-BTC' },
  [usdt]: { decimals: 8, ticker: 'USDt' },
  [axn]: { decimals: 8, ticker: 'AXN' },
}

const connectData: DappConnectConfirmationData = {
  kind: DAPP_CONNECT_CONFIRMATION_KIND,
  requester: swapDappFixture,
  accounts: [
    {
      id: accountGroupFixture.id,
      isConnected: false,
      isCurrent: true,
      name: accountGroupFixture.name,
    },
    {
      id: secondAccountGroupFixture.id,
      isConnected: false,
      isCurrent: false,
      name: secondAccountGroupFixture.name,
    },
  ],
  chains: [
    {
      chainId: liquidTestnetFixture.id,
      family: 'liquid',
      name: network,
      methods: [
        { id: 'getAddress', read: true },
        { id: 'getBalance', read: true },
        { id: 'signPset', read: false },
      ],
    },
  ],
}

export const connectRequest: ConfirmationRequest = {
  data: connectData,
  requester: swapDappFixture,
}

/** Fifteen accounts of five phrases, two of them chosen: the rest is in the sheet. */
export const manyAccountsConnectRequest: ConfirmationRequest = {
  data: {
    ...connectData,
    accounts: manyAccountsFixture.accountGroups.map(({ id, name }, index) => ({
      id,
      isConnected: index === 1,
      isCurrent: index === 0,
      name,
    })),
  } satisfies DappConnectConfirmationData,
  requester: swapDappFixture,
}

export const impersonatingConnectRequest: ConfirmationRequest = {
  data: { ...connectData, requester: impersonatingDappFixture },
  requester: impersonatingDappFixture,
}

/** Both families: each group of reads says whose it is. */
export const multichainConnectRequest: ConfirmationRequest = {
  data: {
    ...connectData,
    chains: [
      ...connectData.chains,
      {
        chainId: bitcoinSignetFixture.id,
        family: 'bitcoin',
        name: bitcoinSignetFixture.name,
        methods: [{ id: 'getAccountAddresses', read: true }],
      },
    ],
  } satisfies DappConnectConfirmationData,
  requester: swapDappFixture,
}

const sendData = (assetId: string, amount: string): SendTransferConfirmationData => ({
  account,
  accountGroupId,
  assetId,
  assets,
  feeAssetId: lbtc,
  kind: SEND_TRANSFER_CONFIRMATION_KIND,
  network,
  review: {
    quotes: FEE_SPEEDS.map(speed => ({
      amount,
      feeRateSatPerKvb: 100,
      feeSats: '260',
      speed,
      targetBlocks: LIQUID_FEE_SPEED_BLOCKS[speed],
    })),
    recipientAddress: confidentialAddress,
    recipientConfidential: true,
  },
})

export const sendRequest = liquidRequest(sendData(lbtc, '500000000'))

/** Real money: a plain network chip. USDt's testnet id is not the mainnet one, so it warns. */
export const sameTickerSendRequest: ConfirmationRequest = {
  ...liquidRequest(sendData(usdt, '6000000000')),
  chain: onMainnet,
}

export const mainnetSendRequest: ConfirmationRequest = { ...sendRequest, chain: onMainnet }

export const impersonatingSendRequest: ConfirmationRequest = {
  ...liquidRequest(sendData(usdt, '6000000000')),
  requester: impersonatingDappFixture,
}

/** A swap the dapp built: USDt and the fee out, AXN in. */
export const signPsetRequest = liquidRequest({
  account,
  accountGroupId,
  assets,
  broadcast: false,
  kind: SIGN_PSET_CONFIRMATION_KIND,
  network,
  policyAssetId: lbtc,
  signInputs: [0],
  transaction: {
    fees: [{ asset: lbtc, amount: '260' }],
    inputs: [
      { amount: '2500000000', asset: usdt, index: 0, owned: true, sighashType: 1 },
      { index: 1, owned: false, sighashType: 1 },
    ],
    issuances: [],
    netEffect: [
      { asset: usdt, amount: '-2500000000' },
      { asset: lbtc, amount: '-260' },
      { asset: axn, amount: '120000000000' },
    ],
    outputs: [
      { amount: '120000000000', asset: axn, index: 0, owned: true, script: '0014aa' },
      { address: confidentialAddress, index: 1, owned: false, script: '0014bb' },
      { amount: '260', asset: lbtc, index: 2, owned: false, script: '' },
    ],
  },
} satisfies SignPsetConfirmationData)

const computed = <T>(value: T) => ({ origin: 'computed', value })
const fromDapp = <T>(value: T) => ({ origin: 'dapp', value })

/** A contract action, described by the dapp's manifest. */
export const contractRequest = liquidRequest({
  accountGroupId,
  assets,
  broadcast: true,
  kind: PROCESS_CT_CONFIRMATION_KIND,
  network,
  speeds: FEE_SPEEDS.map(speed => ({
    feeRateSatPerKvb: 100,
    speed,
    targetBlocks: LIQUID_FEE_SPEED_BLOCKS[speed],
    shown: {
      account: computed(account),
      action: fromDapp('create_offer'),
      blindedAmounts: [],
      feeAsset: computed(lbtc),
      feeSats: computed('52'),
      inputs: [{ asset: computed(lbtc), kind: 'wallet', sats: computed('1000000') }],
      issuances: [],
      netEffect: [{ asset: computed(lbtc), sats: computed('-500052') }],
      outputs: [
        {
          address: computed('tex1pq9w3e5r7t9y1u3i5o7p9a2s4d6f8g0h2j4k6l8z0x2c4v6b7xk2'),
          asset: computed(lbtc),
          kind: 'program',
          label: fromDapp('Collateral held until repayment'),
          name: computed('lending_contract'),
          sats: computed('500000'),
        },
        { asset: computed(lbtc), kind: 'change', sats: computed('499948') },
      ],
      programs: [
        {
          address: computed('tex1pq9w3e5r7t9y1u3i5o7p9a2s4d6f8g0h2j4k6l8z0x2c4v6b7xk2'),
          cmr: computed('dd'.repeat(32)),
          tapleafHash: computed('2f'.repeat(32)),
          utxoType: fromDapp('lending_contract'),
          verified: computed(false),
        },
      ],
      protocol: fromDapp('lending'),
      publishedAmounts: [],
      summary: fromDapp([
        { text: 'Lend out 100 USDt against 0.005 ' },
        { asset: lbtc },
        { text: ' of collateral.' },
      ]),
    },
  })),
})

export const unreadableContractRequest = liquidRequest({ kind: PROCESS_CT_CONFIRMATION_KIND })

export const signMessageRequest = liquidRequest({
  address: confidentialAddress,
  kind: SIGN_MESSAGE_CONFIRMATION_KIND,
  message: 'Sign in to swap.example.com\nNonce: 8f31c2',
  network,
  protocol: 'ecdsa',
} satisfies SignMessageConfirmationData)

export const signIdentityRequest = liquidRequest({
  challenge: '7369676e20696e',
  fingerprint: '9f3c1a027bd441e8',
  identity: 'https://swap.example.com',
  index: 0,
  kind: SIGN_IDENTITY_CONFIRMATION_KIND,
  network,
  text: 'sign in',
} satisfies SignIdentityConfirmationData)

export const identityPublicKeyRequest = liquidRequest({
  identity: 'https://swap.example.com',
  index: 0,
  kind: IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
  network,
} satisfies IdentityPublicKeyConfirmationData)

export const identitySharedKeyRequest = liquidRequest({
  identity: 'https://swap.example.com',
  index: 0,
  kdfInfo: '6f726465722d6368617400',
  kdfInfoFingerprint: '4d8e1c5b7a9f3e2d',
  kdfInfoText: 'order-chat',
  kdfSalt: '',
  kind: IDENTITY_SHARED_KEY_CONFIRMATION_KIND,
  network,
  theirPublicKey: publicKey,
  theirPublicKeyFingerprint: '7c1f9a3e5d2b8c6f',
} satisfies IdentitySharedKeyConfirmationData)

/** A read with no page of its own. */
export const readBalanceRequest = liquidRequest({ kind: 'liquid.getBalance' })

export const bitcoinSendRequest = bitcoinRequest({
  account,
  accountGroupId,
  amount: '150000',
  kind: BITCOIN_SEND_TRANSFER_CONFIRMATION_KIND,
  network: bitcoinSignetFixture.name,
  quotes: FEE_SPEEDS.map(speed => ({
    amount: '150000',
    details: { feeRateSatPerKvb: 2000, targetBlocks: BITCOIN_FEE_SPEED_BLOCKS[speed] },
    family: 'bitcoin',
    fee: '282',
    speed,
  })),
  recipientAddress: signetAddress,
} satisfies BitcoinSendTransferConfirmationData)

export const bitcoinSignPsbtRequest = bitcoinRequest({
  account,
  accountGroupId,
  broadcast: true,
  kind: BITCOIN_SIGN_PSBT_CONFIRMATION_KIND,
  network: bitcoinSignetFixture.name,
  signInputs: [0],
  transaction: {
    fee: '282',
    inputs: [{ amount: '830000', index: 0, isMine: true, txid, vout: 0 }],
    netAmount: '-150282',
    outputs: [
      { address: signetAddress, amount: '150000', index: 0, isChange: false, isMine: false },
      { amount: '679718', index: 1, isChange: true, isMine: true },
    ],
  },
} satisfies BitcoinSignPsbtConfirmationData)

export const bitcoinSignMessageRequest = bitcoinRequest({
  account,
  accountGroupId,
  address: signetAddress,
  kind: BITCOIN_SIGN_MESSAGE_CONFIRMATION_KIND,
  message: 'Sign in to swap.example.com',
  network: bitcoinSignetFixture.name,
  protocol: 'bip322',
} satisfies BitcoinSignMessageConfirmationData)

export const bitcoinAddressesRequest = bitcoinRequest({
  account,
  accountGroupId,
  address: signetAddress,
  kind: BITCOIN_GET_ACCOUNT_ADDRESSES_CONFIRMATION_KIND,
  network: bitcoinSignetFixture.name,
} satisfies BitcoinGetAccountAddressesConfirmationData)

export const payInvoiceRequest = liquidRequest({
  account,
  amount: '40000000',
  assetId: lbtcAssetIdFixture,
  kind: LIGHTNING_PAY_INVOICE_CONFIRMATION_KIND,
  network,
  request: {
    amount: '40000000',
    description: 'Coffee',
    expiresAt: FIXTURE_NOW + 3_600_000,
    kind: 'bolt11',
    payee: publicKey,
    paymentHash: txid,
    request: 'lntb400u1pjq8xz7pp58ad3e0p7e9w0h7d4m3q6u2v5s3c9l0k2j4h6g8f0d2s4a6z8x0c2q',
  },
  scope: liquidScopeFixture,
} satisfies LightningPayInvoiceConfirmationData)

export const makeInvoiceRequest = liquidRequest({
  account,
  amount: '21000000',
  assetId: lbtcAssetIdFixture,
  description: 'Order 1042',
  kind: LIGHTNING_MAKE_INVOICE_CONFIRMATION_KIND,
  network,
  scope: liquidScopeFixture,
} satisfies LightningMakeInvoiceConfirmationData)

export const lightningSignMessageRequest = liquidRequest({
  account,
  kind: LIGHTNING_SIGN_MESSAGE_CONFIRMATION_KIND,
  message: 'Sign in to swap.example.com',
  network,
  scope: liquidScopeFixture,
} satisfies LightningSignMessageConfirmationData)

export const sentReceipt: TransactionReceiptData = {
  assets,
  changes: [{ asset: lbtc, amount: '-500000260' }],
  explorerUrl: `https://blockstream.info/liquidtestnet/tx/${txid}`,
  fee: '0.0000026 L-BTC',
  network,
  txid,
}

/** Signed only: the dapp sends it, or not. */
export const signedReceipt: TransactionReceiptData = {
  assets,
  changes: [
    { asset: usdt, amount: '-2500000000' },
    { asset: lbtc, amount: '-260' },
    { asset: axn, amount: '120000000000' },
  ],
  fee: '0.0000026 L-BTC',
  network,
}

export const lightningReceipt = (
  status: LightningPaymentReceiptData['status'],
): LightningPaymentReceiptData => ({
  amount: '40000000',
  assetId: lbtcAssetIdFixture,
  fee: status === 'complete' ? '12000' : null,
  kind: 'lightning-payment',
  network,
  paymentHash: txid,
  scope: liquidScopeFixture,
  status,
})
