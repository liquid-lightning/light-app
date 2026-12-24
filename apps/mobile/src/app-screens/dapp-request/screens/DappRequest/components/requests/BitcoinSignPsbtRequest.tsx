import {
  BITCOIN_NATIVE_ASSET,
  type BitcoinSignPsbtConfirmationData,
  type ConfirmationRequest,
} from '@repo/wallet-core'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationNote,
  ConfirmationRow,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { MainnetNotice } from '@/app-screens/dapp-request/screens/DappRequest/components/MainnetNotice'
import { useBitcoinAmount } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-bitcoin-amount'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { UiText } from '@/ui/UiText'

import { DetailsGroup } from './DetailsParts'

type Props = { id: string; request: ConfirmationRequest; data: BitcoinSignPsbtConfirmationData }

type Output = BitcoinSignPsbtConfirmationData['transaction']['outputs'][number]

/** A dapp asks this account to sign a Bitcoin transaction the dapp built (a PSBT), and maybe send it. */
export function BitcoinSignPsbtRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()
  const btc = useBitcoinAmount(request.chain)

  const { fee, inputs, netAmount, outputs } = data.transaction
  const signs = new Set(data.signInputs)

  const inputLabel = (isMine: boolean, index: number) => {
    if (!isMine) return t('Not this account')

    return signs.has(index) ? t('This account signs') : t('This account')
  }

  const outputLabel = (output: Output) => {
    if (output.isChange) return t('This account, change')
    if (output.isMine) return t('This account')
    // Only a script without an address carries data (OP_RETURN).
    if (output.address === undefined) return t('Data')

    return t('Not this account')
  }

  return (
    <ConfirmationPage
      request={request}
      notice={<MainnetNotice chain={request.chain} />}
      title={t('Sign a transaction')}
      statement={t('The dapp built this transaction.')}
      signer={t('Signing with {{account}}', { account: signerName(data) })}
      confirmLabel={data.broadcast ? t('Sign and send') : t('Sign')}
      onConfirm={() => respond()}
    >
      <AssetBalanceChanges
        changes={
          netAmount === '0'
            ? []
            : [
                {
                  id: btc.assetId,
                  label: BITCOIN_NATIVE_ASSET.symbol,
                  amount: btc.amount(netAmount, true),
                },
              ]
        }
      />

      <View className='gap-2'>
        <ListGroup>
          <ConfirmationRow
            label={t('Network fee')}
            value={fee === undefined ? t('Unknown') : btc.amountWithLabel(fee)}
          />
        </ListGroup>
        <UiText variant='body-medium' className='text-muted'>
          {t('The fee is set by the dapp and is fixed.')}
        </UiText>
      </View>

      {data.allowedSighash !== undefined && (
        <ConfirmationNote tone='warning'>
          {t(
            'The dapp lets the signatures cover only part of the transaction (sighash type {{type}}). It can still change what they leave out.',
            { type: `0x${data.allowedSighash.toString(16).padStart(2, '0')}` },
          )}
        </ConfirmationNote>
      )}

      {!data.broadcast && (
        <ConfirmationNote tone='info'>
          {t('The wallet signs the transaction and hands the result back to the dapp to send.')}
        </ConfirmationNote>
      )}

      <ConfirmationDetails
        summary={t('{{inputs}} · {{outputs}}', {
          inputs: t('{{count}} input', { count: inputs.length }),
          outputs: t('{{count}} output', { count: outputs.length }),
        })}
      >
        <DetailsGroup
          title={t('Inputs')}
          rows={inputs.map(input => ({
            id: String(input.index),
            index: input.index + 1,
            label: inputLabel(input.isMine, input.index),
            isProvidedByDapp: !input.isMine,
            note: `${input.txid}:${input.vout}`,
            value: input.amount === undefined ? t('Unknown') : btc.amountWithLabel(input.amount),
          }))}
        />
        <DetailsGroup
          title={t('Outputs')}
          rows={outputs.map(output => ({
            id: String(output.index),
            index: output.index + 1,
            label: outputLabel(output),
            address: output.isMine ? undefined : output.address,
            value: btc.amountWithLabel(output.amount),
          }))}
        />
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
