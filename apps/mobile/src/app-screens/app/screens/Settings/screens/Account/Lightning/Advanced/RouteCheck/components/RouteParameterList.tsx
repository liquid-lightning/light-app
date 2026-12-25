import type { BottomSheetRef } from 'heroui-native'
import { type ComponentProps, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { DetailList } from '@/common/DetailList'
import { EditableFact } from '@/common/EditableFact'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

import { ParameterForm } from '../../components/ParameterForm'
import { parseWholeNumber, U32_MAX } from '../../form-scalars'
import type { RouteParameters } from '../route-check'
import { LayersRow } from './LayersRow'
import { SourceRow } from './SourceRow'

type Props = {
  parameters: RouteParameters
  /** What the fee limit is counted in. */
  native: LightningDisplayAsset
  isDisabled: boolean
  onChange: (changed: Partial<RouteParameters>) => void
}

/** What bounds the route, each a fact with a working default; a press changes it. */
export function RouteParameterList({ parameters, native, isDisabled, onChange }: Props) {
  const { t } = useTranslation()
  const { format, parse, toInputText } = useMsatFormat()
  const { source, maxFee, maxDelay, finalCltv, layers } = parameters

  const wholeNumberIssue = (text: string) =>
    parseWholeNumber(text, U32_MAX) === null ? t('Enter a whole number.') : null

  return (
    <DetailList>
      <SourceRow
        value={source}
        isDisabled={isDisabled}
        onChange={next => onChange({ source: next })}
      />
      <LimitRow
        label={t('Maximum fee')}
        value={format(maxFee, native, { full: true, hideable: false })}
        initial={toInputText(maxFee, native)}
        isDisabled={isDisabled}
        amountAsset={native}
        // A fee limit may be zero.
        issueOf={text => (parse(text, native) === null ? t('Enter a valid amount.') : null)}
        onSave={text => onChange({ maxFee: parse(text, native) ?? maxFee })}
      />
      <LimitRow
        label={t('Maximum delay')}
        value={maxDelay === null ? t('Automatic') : t('{{blocks}} blocks', { blocks: maxDelay })}
        initial={maxDelay === null ? null : String(maxDelay)}
        isDisabled={isDisabled}
        isNumber
        hint={t('In blocks')}
        issueOf={wholeNumberIssue}
        onSave={text => onChange({ maxDelay: Number(text) })}
        onRemove={() => onChange({ maxDelay: null })}
      />
      <LimitRow
        label={t('Final CLTV')}
        value={t('{{blocks}} blocks', { blocks: finalCltv })}
        initial={String(finalCltv)}
        isDisabled={isDisabled}
        isNumber
        hint={t('In blocks')}
        issueOf={wholeNumberIssue}
        onSave={text => onChange({ finalCltv: Number(text) })}
      />
      <LayersRow
        value={layers}
        isDisabled={isDisabled}
        onChange={next => onChange({ layers: next })}
      />
    </DetailList>
  )
}

type LimitRowProps = ComponentProps<typeof ParameterForm> & { value: string; isDisabled: boolean }

/** One limit, typed in its sheet. */
function LimitRow({ value, isDisabled, onSave, onRemove, ...form }: LimitRowProps) {
  const sheetRef = useRef<BottomSheetRef>(null)
  const close = () => void sheetRef.current?.dismiss().catch(() => {})

  return (
    <EditableFact ref={sheetRef} label={form.label} value={value} isDisabled={isDisabled}>
      <ParameterForm
        {...form}
        onSave={text => {
          onSave(text)
          close()
        }}
        {...(onRemove && {
          onRemove: () => {
            onRemove()
            close()
          },
        })}
      />
    </EditableFact>
  )
}
