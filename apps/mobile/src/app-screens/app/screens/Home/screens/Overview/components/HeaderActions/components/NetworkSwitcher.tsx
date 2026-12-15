import type { ChainId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Button, Menu, type MenuKey } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/** Switches the selected network; a failed switch tells the user. */
function useSelectChain() {
  const { t } = useTranslation()
  const { chain } = useWalletSelection()
  const selectChain = useMutation(walletMutations.selectChain())

  const select = async (chainId: ChainId) => {
    if (chainId === chain.id) return

    try {
      await selectChain.mutateAsync({ chainId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the network. Try again.") })
    }
  }

  return {
    isPending: selectChain.isPending,
    select: (chainId: ChainId) => void select(chainId),
  }
}

/**
 * The network menu as a native header item (iOS): an icon in the bar, so the
 * right side fits without iOS folding items into its overflow menu. The
 * selected network's name is its label (VoiceOver, overflow) and is checked
 * inside the menu.
 */
export function useNativeNetworkSwitcher() {
  const { t } = useTranslation()
  const { chain, chains } = useWalletSelection()
  const selectChain = useSelectChain()

  return (
    <Stack.Toolbar.Menu
      icon='network'
      accessibilityLabel={t('Network')}
      title={t('Network')}
      disabled={selectChain.isPending}
    >
      <Stack.Toolbar.Label>{chain.name}</Stack.Toolbar.Label>
      {chains.map(candidate => (
        <Stack.Toolbar.MenuAction
          key={candidate.id}
          isOn={candidate.id === chain.id}
          onPress={() => selectChain.select(candidate.id)}
        >
          {candidate.name}
        </Stack.Toolbar.MenuAction>
      ))}
    </Stack.Toolbar.Menu>
  )
}

/** The network menu drawn by the app (Android). */
export function NetworkSwitcher() {
  const { t } = useTranslation()
  const { chain, chains } = useWalletSelection()
  const selectChain = useSelectChain()

  const selectKeys = (keys: Set<MenuKey>) => {
    const selected = chains.find(candidate => keys.has(candidate.id))
    if (selected) selectChain.select(selected.id)
  }

  return (
    <Menu presentation='bottom-sheet'>
      <Menu.Trigger asChild>
        <Button
          variant='ghost'
          size='sm'
          isDisabled={selectChain.isPending}
          accessibilityLabel={t('Network')}
          accessibilityValue={{ text: chain.name }}
        >
          <Button.Label numberOfLines={1}>{chain.name}</Button.Label>
          <UiLucideIcon as={ChevronDownIcon} size={16} className='text-muted' />
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Overlay />
        <Menu.Content presentation='bottom-sheet'>
          <Menu.Label>{t('Network')}</Menu.Label>
          <Menu.Group
            selectionMode='single'
            selectedKeys={[chain.id]}
            onSelectionChange={selectKeys}
            disallowEmptySelection
          >
            {chains.map(candidate => (
              <Menu.Item key={candidate.id} id={candidate.id}>
                <Menu.ItemTitle>{candidate.name}</Menu.ItemTitle>
                <Menu.ItemIndicator />
              </Menu.Item>
            ))}
          </Menu.Group>
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}
