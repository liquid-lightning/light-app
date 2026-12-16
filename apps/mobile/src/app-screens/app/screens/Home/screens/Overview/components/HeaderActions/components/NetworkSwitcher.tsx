import type { ChainId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Button, Menu, type MenuKey } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { familyUi } from '@/common/chain-families'
import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

/**
 * One section per family: its networks, its selected one checked. Switching selects the
 * network for its own family; a failed switch tells the user.
 */
function useNetworkSections() {
  const { t } = useTranslation()
  const { chains, selected } = useWalletSelection()
  const selectChain = useMutation(walletMutations.selectChain())

  const select = async (chainId: ChainId) => {
    if (selected.some(({ chain }) => chain.id === chainId)) return

    try {
      await selectChain.mutateAsync({ chainId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the network. Try again.") })
    }
  }

  return {
    sections: selected.map(({ chain }) => ({
      family: chain.family,
      name: familyUi(chain.family).name,
      selected: chain,
      chains: chains.filter(candidate => candidate.family === chain.family),
    })),
    /** The selected networks' names, for the label. */
    label: selected.map(({ chain }) => chain.name).join(' · '),
    isPending: selectChain.isPending,
    select: (chainId: ChainId) => void select(chainId),
  }
}

/**
 * The network menu as a native header item (iOS): an icon in the bar, so the
 * right side fits without iOS folding items into its overflow menu. The
 * selected networks' names are its label (VoiceOver, overflow) and are checked
 * inside the menu, one section per family.
 */
export function useNativeNetworkSwitcher() {
  const { t } = useTranslation()
  const networks = useNetworkSections()

  return (
    <Stack.Toolbar.Menu
      icon='network'
      accessibilityLabel={t('Network')}
      title={t('Network')}
      disabled={networks.isPending}
    >
      <Stack.Toolbar.Label>{networks.label}</Stack.Toolbar.Label>
      {networks.sections.map(section => (
        <Stack.Toolbar.Menu key={section.family} inline title={section.name}>
          {section.chains.map(candidate => (
            <Stack.Toolbar.MenuAction
              key={candidate.id}
              isOn={candidate.id === section.selected.id}
              onPress={() => networks.select(candidate.id)}
            >
              {candidate.name}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      ))}
    </Stack.Toolbar.Menu>
  )
}

/** The network menu drawn by the app (Android). */
export function NetworkSwitcher() {
  const { t } = useTranslation()
  const networks = useNetworkSections()

  return (
    <Menu presentation='bottom-sheet'>
      <Menu.Trigger asChild>
        <Button
          variant='ghost'
          size='sm'
          isDisabled={networks.isPending}
          accessibilityLabel={t('Network')}
          accessibilityValue={{ text: networks.label }}
        >
          <Button.Label numberOfLines={1}>{networks.label}</Button.Label>
          <UiLucideIcon as={ChevronDownIcon} size={16} className='text-muted' />
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Overlay />
        <Menu.Content presentation='bottom-sheet'>
          {networks.sections.map(section => (
            <Fragment key={section.family}>
              <Menu.Label>{section.name}</Menu.Label>
              <Menu.Group
                selectionMode='single'
                selectedKeys={[section.selected.id]}
                onSelectionChange={(keys: Set<MenuKey>) => {
                  const next = section.chains.find(candidate => keys.has(candidate.id))
                  if (next) networks.select(next.id)
                }}
                disallowEmptySelection
              >
                {section.chains.map(candidate => (
                  <Menu.Item key={candidate.id} id={candidate.id}>
                    <Menu.ItemTitle>{candidate.name}</Menu.ItemTitle>
                    <Menu.ItemIndicator />
                  </Menu.Item>
                ))}
              </Menu.Group>
            </Fragment>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu>
  )
}
