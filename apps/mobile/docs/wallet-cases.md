# Wallet states and their texts

The companion of [wallet-plan.md](wallet-plan.md). A state is listed here only if the code can tell
it apart today, and each row names the field or error code it comes from. If there is no source, the
screen does not show the state.

Send and Receive are drawn from these rows: boards `chain-send`, `chain-senderr`, `chain-pay`,
`chain-payerr`, `chain-receive` and `chain-receiveerr`. The boards `have`, `token`, `nets`, `scan`,
`dapp` and `btn` were redrawn on 23 Dec 2026 from the code; the states that need new code are listed
under "Proposed" in [wallet-plan.md](wallet-plan.md).

## How we write

- Say what happened, then what the user can do. One or two full sentences.
- Use the words other wallets use: send, receive, balance, network fee, invoice, expired, failed.
- The subject is the user, the payment or the app. Networks and money do not "answer", "wait",
  "want" or "sit" anywhere.
- Never give a reason or a time that the code does not have. "The payment failed" is enough when
  the only thing we know is `payment-failed`.
- Reuse a text that is already in `en.json` before writing a new one.

## Send, on-chain

| State                                    | Source                                                  | Text                                                                                           | In the app |
| ---------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------- |
| Not an address or an invoice             | `PaymentRequestResult` `invalid`, `unrecognized`        | Enter a valid address or Lightning invoice.                                                    | yes        |
| Mainnet address on testnet, reverse      | `wrong-network`                                         | This address is for a different network.                                                       | yes        |
| Not enough of the token                  | `missingSats`, `assetId` is the token sent              | Not enough funds to cover the amount and the network fee.                                      | yes        |
| Token is there, L-BTC for the fee is not | `missingSats`, `assetId` is L-BTC, another token sent   | Not enough L-BTC to pay the network fee. Add L-BTC to this wallet and try again.               | new        |
| The fee changed after the review         | `feeSats` in the error; the new fee needs a new inspect | The network fee changed. Please review the transfer again.                                     | yes        |
| The network refused it                   | `TransactionRefusedError.refusal`                       | The network refused the transaction: {{reason}}                                                | yes        |
| Broadcast failed, outcome unknown        | `stage: 'broadcast'`, `wallet_transfer_failed`          | The transfer may have been sent. Check your activity, or try again: it will not be paid twice. | yes        |

"Will not be paid twice" is true: the same idempotency key broadcasts the same transaction.

## Send, Lightning

| State                        | Source                                                          | Text                                                                                  | In the app |
| ---------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------- |
| The invoice has expired      | `bolt11.expiresAt`; an asset invoice has no such field          | This invoice has expired. Ask for a new one.                                          | new        |
| More than Lightning can send | the request's `amount` above `canSend`                          | You can send up to {{amount}} over Lightning.                                         | new        |
| No channel in the token      | `HoldingPosition.hasChannel`                                    | Open a channel to pay with {{symbol}} over Lightning.                                 | yes        |
| The node is starting         | `starting`, `waking`, code `unavailable`                        | Your node is still waking up. Try again in a moment.                                  | yes        |
| No connection to the service | code `transport`                                                | Couldn't reach the Lightning service. Check your connection and try again.            | yes        |
| The payment failed           | `PaymentResult` `failed`; no reason comes with it               | The payment didn't go through. Nothing was paid.                                      | yes        |
| Still in progress            | `PaymentResult` `pending`                                       | The payment is still on its way. The account activity shows how it ends.              | yes        |
| Outcome unknown, BOLT12 only | `LightningBolt12Payment` `unknown`, `isLightningOutcomeUnknown` | The payment may have gone out. Check the account activity before paying again.        | yes        |
| Paid with another token      | `quotePayment`                                                  | At most {{amount}} including routing fees, swapped to {{symbol}} by the swap service. | yes        |

## Receive

| State                           | Source                        | Text                                                  | In the app |
| ------------------------------- | ----------------------------- | ----------------------------------------------------- | ---------- |
| More than Lightning can receive | the amount above `canReceive` | You can receive up to {{amount}} over Lightning.      | yes        |
| The invoice expired             | `LightningInvoice` `expired`  | This invoice can no longer be paid. Create a new one. | yes        |

## Balance and networks

| State                             | Source                                                  | Text                                          | In the app |
| --------------------------------- | ------------------------------------------------------- | --------------------------------------------- | ---------- |
| A network did not sync            | `PortfolioSnapshot.error`; old data and `syncedAt` stay | Couldn't sync {{network}}. Retrying…          | yes        |
| Added server does not respond     | `backend-unreachable`                                   | Couldn't reach this backend.                  | yes        |
| It runs a network we already have | `chain-exists`                                          | This network already exists. Edit it instead. | yes        |
| It runs another network           | `chain-mismatch`                                        | This backend serves a different network.      | yes        |

## Channels and node

The steps come from `LightningOperation`: `waiting`, `sent`, `done`, `failed`. There is no time left
in it, so no screen promises minutes. Why a step stopped is `stopCode`, one of the Lightning codes.

## Dapps

| State                          | Source                            | Shown as                                                                          |
| ------------------------------ | --------------------------------- | --------------------------------------------------------------------------------- |
| Verified, unverified, mismatch | `verified.validation`             | As today: a label, and a warning for `INVALID`                                    |
| Withdrawn or expired           | the request's `signal` is aborted | One text for both: the code does not tell them apart                              |
| The transaction cannot be read | the request's own preview fails   | The wallet could not read what the dapp asked for, so nothing was signed or sent. |

## Removed from the design

Nothing in the code can tell these today, and no screen may show them:

- The name of a foreign network ("This is a Tron address"). We only know that the text is not ours.
- Why a Lightning payment failed ("they are offline or have no room").
- "They sent 35 of the 40 you asked for": an address is not tied to a requested amount.
- Minutes until a payment, a move or a channel is done.
- Turning a network off. Today each family has one selected network; there is no off state.
- Ethereum and any network that is not Bitcoin or Liquid.

## Not states but features

These need new code in core. Each is a separate decision, not a part of the redesign:

- Move and pay in one go. The parts exist (`openChannel`, `pay`), the operation that joins them does
  not, and it continues only while the app is open. Until then: "You can send up to …" and a button
  that opens the Open a channel screen.
- Close a channel to send more from it.
- One token across networks.

## Examples

Texts the app had, and what replaced them:

| Before                                              | After                                                       |
| --------------------------------------------------- | ----------------------------------------------------------- |
| Paying makes room; being paid fills it.             | Each payment you send increases the amount you can receive. |
| Ready to pay {{send}}, to be paid up to {{receive}} | Send up to {{send}} · receive up to {{receive}}             |
| Yours to pay / Room to be paid                      | Can send / Can receive                                      |
| The Lightning service turned it down.               | The Lightning service rejected the request.                 |
| Waiting for the network, about 2 min                | Waiting for confirmation                                    |

When Lightning is offline, the screens show the node's own failure text (`LightningFailure`), not one
sentence for every cause.
