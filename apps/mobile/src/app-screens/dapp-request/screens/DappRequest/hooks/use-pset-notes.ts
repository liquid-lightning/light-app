import type { SignatureScopeFacts } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

type PartialScope = Extract<SignatureScopeFacts, { kind: 'partial' }>

/** An issuance, with its amounts already formatted; a missing amount is confidential. */
type IssuanceFacts = { position: number; reissues: boolean; minted?: string; tokens?: string }

/** The warnings a transaction to sign carries, as whole translated sentences. */
export function usePsetNotes() {
  const { t } = useTranslation()

  const coverage = ({ input, inputs, outputs }: PartialScope) => {
    const sentences = {
      'all-paired': () =>
        t('The signature on input {{input}} covers every input and output {{input}}.', { input }),
      'all-none': () =>
        t('The signature on input {{input}} covers every input and no outputs.', { input }),
      'one-all': () =>
        t('The signature on input {{input}} covers only that input and every output.', { input }),
      'one-paired': () =>
        t('The signature on input {{input}} covers only that input and output {{input}}.', {
          input,
        }),
      'one-none': () =>
        t('The signature on input {{input}} covers only that input and no outputs.', { input }),
    } satisfies Record<
      Exclude<`${PartialScope['inputs']}-${PartialScope['outputs']}`, 'all-all'>,
      () => string
    >

    // Every input and every output is the whole transaction, which carries no scope.
    return sentences[`${inputs}-${outputs}` as keyof typeof sentences]()
  }

  const consequences = {
    'add-inputs': t('Others can add inputs to the transaction.'),
    'send-anywhere': t('Whoever holds the signed transaction can send these funds anywhere.'),
    'change-everything': t('Whoever holds the signed transaction can change everything else.'),
    'change-other-outputs': t('Whoever holds the signed transaction can change the other outputs.'),
  } satisfies Record<PartialScope['consequence'], string>

  const scopeWarning = (scope: SignatureScopeFacts) => {
    if (scope.kind === 'unrecognised') {
      return t('Input {{input}} asks for a signature the wallet does not recognise.', {
        input: scope.input,
      })
    }

    // Two whole sentences: what the signature covers, then what that allows.
    return `${coverage(scope)} ${consequences[scope.consequence]}`
  }

  const issuanceNote = ({ position, reissues, minted, tokens }: IssuanceFacts) => {
    if (reissues) {
      return minted === undefined
        ? t('Input {{position}} reissues an asset: a confidential amount will get minted.', {
            position,
          })
        : t('Input {{position}} reissues an asset: {{minted}} will get minted.', {
            position,
            minted,
          })
    }

    if (minted === undefined) {
      return tokens === undefined
        ? t('Input {{position}} issues a new asset: a confidential amount will get minted.', {
            position,
          })
        : t(
            'Input {{position}} issues a new asset: a confidential amount and {{tokens}} reissuance tokens will get minted.',
            { position, tokens },
          )
    }

    return tokens === undefined
      ? t('Input {{position}} issues a new asset: {{minted}} will get minted.', {
          position,
          minted,
        })
      : t(
          'Input {{position}} issues a new asset: {{minted}} and {{tokens}} reissuance tokens will get minted.',
          { position, minted, tokens },
        )
  }

  return { scopeWarning, issuanceNote }
}
