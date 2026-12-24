import {
  type ConfirmationRequest,
  DEFAULT_FEE_SPEED,
  type FeeSpeed,
  type FeeSpeedChoice,
  LIQUID_FAMILY,
  type ProcessCtConfirmationData,
} from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmationPage } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationPage'
import {
  ConfirmationDetails,
  ConfirmationNote,
  DappProvided,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { MainnetNotice } from '@/app-screens/dapp-request/screens/DappRequest/components/MainnetNotice'
import { useConfirmationEntry } from '@/app-screens/dapp-request/screens/DappRequest/confirmation-entry'
import { useKnownAsset } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-known-asset'
import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { useSignerName } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-signer-name'
import { AssetBalanceChanges } from '@/common/AssetBalanceChanges'
import { FamilyFeeDetails } from '@/common/chain-families'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import { FeeSpeedRow } from '@/common/FeeSpeedRow'
import { UiText } from '@/ui/UiText'

import { usePsetNotes } from '../../hooks/use-pset-notes'
import { AssetsSection, DetailsGroup, type DetailsRow } from './DetailsParts'

type Props = { id: string; request: ConfirmationRequest; data: ProcessCtConfirmationData }

type Shown = ProcessCtConfirmationData['speeds'][number]['shown']

type FlowRow = Shown['inputs'][number]

type BlindingWord = Shown['publishedAmounts'][number]['reason']['value']

/** A dapp asks this account to sign, and maybe send, a transaction its manifest describes. */
export function ProcessCtRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const signerName = useSignerName()
  const { isBusy } = useConfirmationEntry()
  const assetOf = useKnownAsset(data.assets, request.chain)
  const notes = usePsetNotes()
  const [chosen, setChosen] = useState<FeeSpeed>(DEFAULT_FEE_SPEED)

  const speed =
    data.speeds.find(candidate => candidate.speed === chosen) ?? data.speeds[data.speeds.length - 1]
  const { shown } = speed
  const amountOf = (sats: { value: string }, asset: { value: string }) =>
    assetOf(asset.value).amountWithLabel(sats.value)

  const changes = shown.netEffect.map(effect => {
    const asset = assetOf(effect.asset.value)

    return {
      id: asset.assetId,
      label: asset.label,
      note: asset.warning,
      isWarning: true,
      amount: asset.amount(effect.sats.value, true),
    }
  })

  const flowRow = (row: FlowRow, at: number): DetailsRow => {
    const base = { id: String(at), index: at + 1, value: amountOf(row.sats, row.asset) }
    const labelled =
      row.label === undefined
        ? {}
        : { note: t('dapp: {{note}}', { note: row.label.value }), isNoteByDapp: true }

    switch (row.kind) {
      case 'wallet':
        return { ...base, label: t('This account'), ...labelled }
      case 'change':
        return { ...base, label: t('This account, change'), ...labelled }
      case 'taproot':
        return {
          ...base,
          label: t('Taproot output'),
          address: row.outputKey?.value,
          // A label already marks the row as the dapp's.
          isProvidedByDapp: row.label === undefined,
          ...labelled,
        }
      case 'data':
        return {
          ...base,
          label:
            row.label?.value ?? (row.name === undefined ? t('Data') : readable(row.name.value)),
          isProvidedByDapp: true,
          value: t('{{count}} bytes', { count: row.dataBytes ?? 0 }),
        }
      case 'address': {
        const named = row.label?.value ?? (row.name && readable(row.name.value))

        return {
          ...base,
          label: t('Not this account'),
          address: row.address?.value,
          isProvidedByDapp: row.address?.origin === 'dapp',
          ...(named === undefined
            ? {}
            : { note: t('dapp: {{note}}', { note: named }), isNoteByDapp: true }),
        }
      }
      default:
        return {
          ...base,
          label: readable(row.name?.value ?? ''),
          address: row.address?.value,
          isProvidedByDapp: row.address?.origin === 'dapp',
          ...labelled,
        }
    }
  }

  // Why an amount stays public, by the word the core decided it with.
  const publishedReasons = {
    'beside-lone-output': t(
      'Every input amount is public, so one blinded output alone could be worked out from the other amounts; blinding the change as well keeps the outputs hidden.',
    ),
    chain: t('Nothing says otherwise and this network blinds an output by default.'),
    'confidential-input': t(
      'This action spends a blinded amount, and the network accepts that only if something it pays out is blinded too.',
    ),
    'lone-output': t(
      'Every input amount is public and no other output is blinded, so this amount could be worked out from the other amounts anyway.',
    ),
    output: t('This protocol asks for it to be blinded.'),
    'spendable-change': t(
      'The protocol does not ask for the change to be blinded, so the amount stays explicit for the next action to spend.',
    ),
    unblindable: t("This output's own contract has to read the amount."),
  } satisfies Record<BlindingWord, string>

  const detailAssets = [
    ...shown.netEffect.map(effect => effect.asset.value),
    ...[...shown.inputs, ...shown.outputs].map(row => row.asset.value),
    ...shown.issuances.flatMap(issuance => [issuance.asset.value, issuance.token.value]),
  ].map(assetOf)

  return (
    <ConfirmationPage
      request={request}
      notice={<MainnetNotice chain={request.chain} />}
      title={readable(shown.action.value)}
      statement={
        shown.summary !== undefined && (
          <View className='gap-1'>
            {/* The dapp's own words, shown as given. */}
            <UiText variant='body-medium' className='text-muted'>
              {shown.summary.value
                .map(part => ('text' in part ? part.text : assetOf(part.asset).label))
                .join('')}
            </UiText>
            <DappProvided className='self-start'>{t('Described by the dapp')}</DappProvided>
          </View>
        )
      }
      signer={t('Signing with {{account}}', {
        account: signerName({ account: shown.account.value, accountGroupId: data.accountGroupId }),
      })}
      confirmLabel={data.broadcast ? t('Sign and send') : t('Sign')}
      onConfirm={() => respond({ speed: speed.speed } satisfies FeeSpeedChoice)}
    >
      <AssetBalanceChanges changes={changes} />
      <DetailList>
        <DetailRow label={t('Network fee')} value={amountOf(shown.feeSats, shown.feeAsset)} />
        <FeeSpeedRow
          value={speed.speed}
          options={data.speeds.map(candidate => ({
            fee: candidate.shown.feeSats.value,
            speed: candidate.speed,
            wait: (
              <FamilyFeeDetails
                fee={{
                  family: LIQUID_FAMILY,
                  details: {
                    feeRateSatPerKvb: candidate.feeRateSatPerKvb,
                    targetBlocks: candidate.targetBlocks,
                  },
                }}
              />
            ),
          }))}
          isDisabled={isBusy}
          onChange={setChosen}
        />
      </DetailList>

      {shown.issuances.map(issuance => (
        <ConfirmationNote key={issuance.asset.value} tone='warning'>
          {notes.issuanceNote({
            position: issuance.index + 1,
            minted: amountOf(issuance.sats, issuance.asset),
            reissues: issuance.kind === 'reissue',
            tokens:
              issuance.tokenSats.value === '0'
                ? undefined
                : amountOf(issuance.tokenSats, issuance.token),
          })}
        </ConfirmationNote>
      ))}

      {shown.publishedAmounts[0] !== undefined && (
        <ConfirmationNote tone='info'>
          {publishedReasons[shown.publishedAmounts[0].reason.value]}
        </ConfirmationNote>
      )}

      {!data.broadcast && (
        <ConfirmationNote tone='info'>
          {t('The wallet signs the transaction and hands the result back to the dapp to send.')}
        </ConfirmationNote>
      )}

      <ConfirmationDetails
        summary={t('{{inputs}} · {{outputs}}', {
          inputs: t('{{count}} input', { count: shown.inputs.length }),
          outputs: t('{{count}} output', { count: shown.outputs.length }),
        })}
      >
        <DetailsGroup title={t('Inputs')} rows={shown.inputs.map(flowRow)} />
        <DetailsGroup title={t('Outputs')} rows={shown.outputs.map(flowRow)} />
        {shown.programs.length > 0 && (
          <DetailsGroup
            title={t('Contracts')}
            // Two programs may share an address (one contract spent and recreated), so rows key by position.
            rows={shown.programs.map((program, at) => ({
              id: String(at),
              label: readable(program.utxoType.value),
              note: program.cmr.value,
              value: program.verified.value ? t('On-chain') : t('New'),
            }))}
          />
        )}
        <AssetsSection assets={detailAssets} />
      </ConfirmationDetails>
    </ConfirmationPage>
  )
}

const KEPT_TERM = /(op_return)/i

/** A manifest name (`camelCase`, `snake_case`, `kebab-case`) as words; OP_RETURN keeps its form. */
function readable(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(KEPT_TERM)
    .map(part => (KEPT_TERM.test(part) ? part : part.replace(/[_-]+/g, ' ')))
    .join('')
    .trim()
    .toLowerCase()

  return KEPT_TERM.test(words.split(' ')[0] ?? '')
    ? words
    : words.charAt(0).toUpperCase() + words.slice(1)
}
