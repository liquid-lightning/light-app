import type { AccountGroupId, LightningScope } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningScope } from '@/app-screens/app/screens/Settings/hooks/use-lightning-scope'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

type Props = {
  accountGroupId: AccountGroupId
}

/**
 * The account's Lightning page; the only Lightning entry before Enable, shown
 * where the network has a service, after its own separator from the row above.
 */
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
    <>
      <Separator />
      <Link
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning',
          params: { accountGroupId: scope.accountGroupId },
        }}
        asChild
      >
        <ListGroup.Item>
          <ListGroup.ItemPrefix>
            <UiLucideIcon as={ZapIcon} size={20} className='text-warning' />
          </ListGroup.ItemPrefix>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{t('Lightning')}</ListGroup.ItemTitle>
            <ListGroup.ItemDescription>{isEnabled ? t('On') : t('Off')}</ListGroup.ItemDescription>
          </ListGroup.ItemContent>
          <ListGroup.ItemSuffix />
        </ListGroup.Item>
      </Link>
    </>
  )
}
