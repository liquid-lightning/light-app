import {
  type ConfirmationRequest,
  SignatureScope,
  type SignPsetConfirmationData,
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
import { useKnownAsset } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-known-asset'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { useFormatUnits } from '@/common/use-format-units'
import { UiText } from '@/ui/UiText'

import { usePsetNotes } from '../../hooks/use-pset-notes'
import { AssetsSection, DetailsGroup } from './DetailsParts'

type Props = { id: string; request: ConfirmationRequest; data: SignPsetConfirmationData }

type Output = SignPsetConfirmationData['transaction']['outputs'][number]

/** A dapp asks this account to sign a transaction the dapp built, and maybe send it. */
export function SignPsetRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()
  const assetOf = useKnownAsset(data.assets, request.chain)
  const formatUnits = useFormatUnits()
  const notes = usePsetNotes()

  const { inputs, issuances, outputs, netEffect, fees } = data.transaction
  const signs = new Set(data.signInputs)
  // Blinded amounts stay unknown to the wallet.
  const amountOf = (amount: string | undefined, asset: string | undefined) =>
    amount === undefined || asset === undefined
      ? t('Confidential')
      : assetOf(asset).amountWithLabel(amount)
  const fee =
    fees
      .map(row =>
        row.asset === data.policyAssetId
          ? t('{{fee}} sats', { fee: formatUnits(row.amount, 0) })
          : assetOf(row.asset).amountWithLabel(row.amount),
      )
      .join(' + ') || t('None')
  const warnings = inputs
    .filter(input => signs.has(input.index))
    .map(input => new SignatureScope(input.sighashType, input.index, outputs.length).scope)
    .filter(scope => scope !== undefined)
    .map(notes.scopeWarning)
  const issuanceNotes = issuances.map(issuance =>
    notes.issuanceNote({
      position: issuance.index + 1,
      minted: issuance.amount === undefined ? undefined : amountOf(issuance.amount, issuance.asset),
      reissues: issuance.kind === 'reissuance',
      tokens:
        issuance.tokenAmount === undefined
          ? undefined
          : amountOf(issuance.tokenAmount, issuance.token),
    }),
  )

  const inputLabel = (owned: boolean, index: number) => {
    if (!owned) return t('Not this account')

    return signs.has(index) ? t('This account signs') : t('This account')
  }

  const outputLabel = (output: Output) => {
    if (output.owned) return t('This account')
    if (output.script === '') return t('Network fee')
    if (output.address !== undefined) return t('Not this account')

    return output.script.startsWith('6a') ? t('Data') : t('Script')
  }

  const changes = netEffect.map(effect => {
    const asset = assetOf(effect.asset)

    return {
      id: asset.assetId,
      label: asset.label,
      note: asset.warning,
      isWarning: true,
      amount: asset.amount(effect.amount, true),
    }
  })

  const detailAssets = [
    ...netEffect.map(effect => effect.asset),
    ...fees.map(row => row.asset),
    ...[...inputs, ...outputs].flatMap(row => (row.asset === undefined ? [] : [row.asset])),
    ...issuances.flatMap(issuance =>
      [issuance.asset, issuance.token].filter(asset => asset !== undefined),
    ),
  ].map(assetOf)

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
      <AssetBalanceChanges changes={changes} />

      <View className='gap-2'>
        <ListGroup>
          <ConfirmationRow label={t('Network fee')} value={fee} />
        </ListGroup>
        <UiText variant='body-medium' className='text-muted'>
          {t('The fee is set by the dapp and is fixed.')}
        </UiText>
      </View>

      {[...issuanceNotes, ...warnings].map(warning => (
        <ConfirmationNote key={warning} tone='warning'>
          {warning}
        </ConfirmationNote>
      ))}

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
            label: inputLabel(input.owned, input.index),
            isProvidedByDapp: !input.owned,
            value: amountOf(input.amount, input.asset),
          }))}
        />
        <DetailsGroup
          title={t('Outputs')}
          rows={outputs.map(output => ({
            id: String(output.index),
            index: output.index + 1,
            label: outputLabel(output),
            address: output.owned ? undefined : output.address,
            value: amountOf(output.amount, output.asset),
          }))}
        />
        <AssetsSection assets={detailAssets} />
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}
