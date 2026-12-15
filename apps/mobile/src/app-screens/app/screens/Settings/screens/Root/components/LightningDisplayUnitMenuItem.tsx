import type { LightningScope } from '@repo/wallet-core'
import { ListGroup, Select, Separator } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningScope } from '@/app-screens/app/screens/Settings/hooks/use-lightning-scope'
import type { TranslationKey } from '@/core/localization/resources'
import {
  type LightningDisplayUnit,
  lightningDisplayUnitStore,
} from '@/store/modules/lightning-display-unit'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

// Source keys, translated at render: module scope would freeze the first locale.
// light-app's labels (`SettingsTab.kt:65-87`).
const UNIT_LABELS = {
  sat: 'sat',
  msat: 'msat',
  btc: 'L-BTC',
} as const satisfies Record<LightningDisplayUnit, TranslationKey>

/**
 * light-app's display unit for Lightning amounts; shown once the selected
 * account has Lightning, after its own separator from the row above.
 */
export function LightningDisplayUnitMenuItem() {
  const scope = useLightningScope()

  if (!scope) return null

  return <DisplayUnitSelect scope={scope} />
}

function DisplayUnitSelect({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const { isEnabled } = useLightning(scope)
  const unit = lightningDisplayUnitStore.useStore(state => state.unit)
  const setUnit = lightningDisplayUnitStore.useStore(state => state.setUnit)

  if (!isEnabled) return null

  return (
    <>
      <Separator />
      <Select
        presentation='dialog'
        value={{ value: unit, label: t(UNIT_LABELS[unit]) }}
        onValueChange={option => {
          if (option) setUnit(option.value as LightningDisplayUnit)
        }}
      >
        <Select.Trigger variant='unstyled' asChild>
          <ListGroup.Item>
            <ListGroup.ItemPrefix>
              <UiLucideIcon as={ZapIcon} size={20} className='text-accent' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{t('Display unit')}</ListGroup.ItemTitle>
              <ListGroup.ItemDescription>{t(UNIT_LABELS[unit])}</ListGroup.ItemDescription>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix />
          </ListGroup.Item>
        </Select.Trigger>
        <Select.Portal>
          <Select.Overlay />
          <Select.Content presentation='dialog'>
            <Select.ListLabel>{t('Display unit')}</Select.ListLabel>
            {(Object.keys(UNIT_LABELS) as LightningDisplayUnit[]).map(value => (
              <Select.Item key={value} value={value} label={t(UNIT_LABELS[value])} />
            ))}
          </Select.Content>
        </Select.Portal>
      </Select>
    </>
  )
}
