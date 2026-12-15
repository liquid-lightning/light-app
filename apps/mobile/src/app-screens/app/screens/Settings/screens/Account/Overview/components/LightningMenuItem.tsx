import type { AccountGroupId, LightningScope } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { useLightningScope } from '@/app-screens/app/screens/Settings/hooks/use-lightning-scope'
import { useLightning } from '@/common/Lightning/use-lightning'

type Props = {
  accountGroupId: AccountGroupId
}

/** The account's Lightning page; the only Lightning entry before Enable, shown where the network has a service. */
export function LightningMenuItem({ accountGroupId }: Props) {
  const scope = useLightningScope(accountGroupId)

  if (!scope) return null

  return <LightningLink scope={scope} />
}

function LightningLink({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const { isAvailable, isEnabled } = useLightning(scope)

  if (!isAvailable) return null

  return (
    <Link
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning',
        params: { accountGroupId: scope.accountGroupId },
      }}
      asChild
    >
      <SettingsMenuItem
        icon={ZapIcon}
        iconTone='warning'
        title={t('Lightning')}
        subtitle={isEnabled ? t('On') : t('Off')}
      />
    </Link>
  )
}
