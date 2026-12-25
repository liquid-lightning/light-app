import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { useReadPayee } from '@/app-screens/app/screens/Home/hooks/use-read-payee'
import { useTokens } from '@/app-screens/app/screens/Home/hooks/use-tokens'

/** What a scanned code says to send, or what is wrong with it. */
type CodeReading =
  /** The asset it names itself, as an invoice and a payment link do; none for a bare address. */
  { assetId: string | undefined } | { issue: string }

/**
 * Reads a code scanned from Home, where neither a token nor a network was picked. A Lightning
 * request is told by its network's node, and a payment link names its asset: Send goes on with
 * those. A bare address names nothing, so there the person picks what to send.
 */
export function useReadCode() {
  const { t } = useTranslation()
  const { selected } = useWalletSelection()
  const { tokens } = useTokens()
  const { readOn } = useReadPayee()

  return async (text: string): Promise<CodeReading> => {
    let issue: string | undefined

    for (const scopedChain of selected) {
      const reading = await readOn(scopedChain, text)

      switch (reading.kind) {
        case 'request':
        case 'lightning-off':
          return {
            assetId: tokens.find(
              ({ lead }) => lead.isNative && lead.chainId === scopedChain.chain.id,
            )?.lead.assetId,
          }
        case 'address':
          return { assetId: reading.assetId }
        case 'issue':
          // A network that knows the text for one of its own says best what is wrong with it.
          if (!reading.isUnreadable) issue ??= reading.issue
      }
    }

    return {
      issue: issue ?? t("It isn't an address, a Lightning invoice or a WalletConnect link."),
    }
  }
}
