import type { LightningStatus } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

import { LightningStatusChip } from './LightningStatusChip'

const TONES = {
  asleep: 'muted',
  connecting: 'muted',
  failed: 'danger',
  on: 'accent',
  starting: 'muted',
  waking: 'muted',
} as const satisfies Record<Exclude<LightningStatus['state'], 'off'>, string>

type Props = {
  scopedChain: ScopedChain
  /** Undefined when reading it failed. */
  status: LightningStatus | undefined
  onRetry: () => void
  onTurnOn: () => void
}

/** One network's Lightning: its node, opening its page; or off, with "Turn on" in place. */
export function NetworkRow({ scopedChain: { chain, scope }, status, onRetry, onTurnOn }: Props) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()

  if (!status || status.state === 'off') {
    const isOff = status !== undefined

    return (
      // As one element, the row would hide its button from VoiceOver.
      <ListGroup.Item accessible={false}>
        <ListGroup.ItemPrefix>
          <UiDebossIcon icon={ZapIcon} tone='muted' isFilled />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>{chain.name}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>
            {isOff ? t('Off') : t("Couldn't load Lightning")}
          </ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <Button
            variant='tertiary'
            size='sm'
            accessibilityHint={chain.name}
            onPress={isOff ? onTurnOn : onRetry}
          >
            {isOff ? t('Turn on') : t('Try again')}
          </Button>
        </ListGroup.ItemSuffix>
      </ListGroup.Item>
    )
  }

  const description = (() => {
    if (status.state === 'failed') return errorMessage.ofFailure(status.code)
    if ('custody' in status && status.custody === 'service') return t('Held by the service')

    return undefined
  })()

  return (
    <Link
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
        params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
      }}
      asChild
    >
      <UiListGroupPressableItem>
        <ListGroup.ItemPrefix>
          <UiDebossIcon icon={ZapIcon} tone={TONES[status.state]} isFilled />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>{chain.name}</ListGroup.ItemTitle>
          {description !== undefined && (
            <ListGroup.ItemDescription numberOfLines={2}>{description}</ListGroup.ItemDescription>
          )}
        </ListGroup.ItemContent>
        <LightningStatusChip status={status} className='self-center' />
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
