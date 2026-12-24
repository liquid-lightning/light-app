import type { AccountGroupId } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { usePhraseNumber } from './use-phrase-number'

/** The account a request runs on: its name, which its confirmation gives, and its id. */
type Signer = { account: string; accountGroupId?: AccountGroupId }

/** Names a request's account, with its recovery phrase when the device has several. */
export function useSignerName() {
  const { t } = useTranslation()
  const phraseNumberOf = usePhraseNumber()

  return ({ account, accountGroupId }: Signer) => {
    const number = phraseNumberOf(accountGroupId)

    return number === undefined
      ? account
      : t('{{account}} · Phrase {{number}}', { account, number })
  }
}
