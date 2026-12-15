import { NativeTabs } from 'expo-router/native-tabs'
import { useTranslation } from 'react-i18next'
import { useCSSVariable } from 'uniwind'

import WalletSelectionGuard from '@/app-screens/components/WalletSelectionGuard'
import { useDappRequestHost } from '@/app-screens/dapp-request/hooks/use-dapp-request-host'

// Every tab reads the selected account and network; the guard owns their
// loading and failure.
export default function AppLayout() {
  const { t } = useTranslation()
  useDappRequestHost()
  const accentColor = useCSSVariable('--accent')
  const backgroundColor = useCSSVariable('--background')
  const mutedColor = useCSSVariable('--muted')

  return (
    <WalletSelectionGuard>
      <NativeTabs
        iconColor={{
          default: String(mutedColor),
          selected: String(accentColor),
        }}
        tintColor={String(accentColor)}
        backgroundColor={String(backgroundColor)}
      >
        <NativeTabs.Trigger name='(home)'>
          <NativeTabs.Trigger.Label>{t('Home')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf='house.fill' />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name='settings'>
          <NativeTabs.Trigger.Icon sf='gearshape.fill' />
          <NativeTabs.Trigger.Label>{t('Settings')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </WalletSelectionGuard>
  )
}
