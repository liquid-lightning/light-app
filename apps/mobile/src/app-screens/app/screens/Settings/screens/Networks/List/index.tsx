import { CHAIN_FAMILIES, isTestChain, type ChainsState } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { Button, Description, ListGroup, Separator, Tabs } from 'heroui-native'
import { PlusIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { familyUi } from '@/common/chain-families'
import { emitter } from '@/core'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupSection from '@/ui/UiListGroup/section'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { NetworkRow, SelectableNetworkRow } from './components/NetworkRow'

/**
 * The networks the wallet uses: the main ones, or the test ones with one to pick per family. The
 * segment switches every family at once, so Home never shows a real coin beside a test one.
 */
export default function NetworkList() {
  const { t } = useTranslation()
  const chains = useQuery(walletQueries.chains())

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href='/settings/networks/add' asChild>
              <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={t('Add network')}>
                <UiLucideIcon as={PlusIcon} size={20} className='text-foreground' />
              </Button>
            </Link>
          ),
        }}
      />
      {(() => {
        const { data } = chains

        if (!data && chains.isPending) {
          return (
            <UiPage scrollEnabled={false}>
              <UiSkeleton label={t('Loading networks')}>
                <UiListGroupSectionSkeleton rows={2} prefix='icon' hasDescription />
              </UiSkeleton>
            </UiPage>
          )
        }

        if (!data) {
          return (
            <UiPage isCentered>
              <UiEmptyError
                title={t("Couldn't load networks")}
                onRetry={() => void chains.refetch()}
                isRetrying={chains.isFetching}
              />
            </UiPage>
          )
        }

        return <Networks state={data} />
      })()}
    </>
  )
}

function Networks({ state }: { state: ChainsState }) {
  const { t } = useTranslation()
  const setTestNetworks = useMutation(walletMutations.setTestNetworks())
  const selectChain = useMutation(walletMutations.selectChain())
  const isPending = setTestNetworks.isPending || selectChain.isPending
  // The segment moves with the press, before the wallet has switched.
  const isTest = setTestNetworks.isPending ? setTestNetworks.variables.isTest : state.isTest

  const settle = async (switching: Promise<ChainsState>) => {
    try {
      await switching
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the network. Try again.") })
    }
  }

  return (
    <UiPage>
      <Tabs
        value={isTest ? 'testnet' : 'mainnet'}
        onValueChange={next => {
          if (isPending || (next === 'testnet') === state.isTest) return

          void settle(setTestNetworks.mutateAsync({ isTest: next === 'testnet' }))
        }}
      >
        <Tabs.List className='self-stretch'>
          <Tabs.Indicator />
          <Tabs.Trigger value='mainnet' className='flex-1'>
            <Tabs.Label>{t('Mainnet')}</Tabs.Label>
          </Tabs.Trigger>
          <Tabs.Trigger value='testnet' className='flex-1'>
            <Tabs.Label>{t('Testnet')}</Tabs.Label>
          </Tabs.Trigger>
        </Tabs.List>
      </Tabs>
      {(() => {
        const shown = state.chains.filter(chain => isTestChain(chain.id) === isTest)

        // Each family has one main network: nothing to pick.
        if (!isTest) {
          return (
            <ListGroup>
              {shown.map((chain, index) => (
                <Fragment key={chain.id}>
                  {index > 0 && <Separator />}
                  <NetworkRow chain={chain} />
                </Fragment>
              ))}
            </ListGroup>
          )
        }

        return (
          <>
            <Description>{t('Home shows test coins. They have no value.')}</Description>
            {CHAIN_FAMILIES.map(family => (
              <UiListGroupSection key={family} title={familyUi(family).name}>
                {shown
                  .filter(chain => chain.family === family)
                  .map((chain, index) => {
                    const isSelected = state.selected[family] === chain.id

                    return (
                      <Fragment key={chain.id}>
                        {index > 0 && <Separator />}
                        <SelectableNetworkRow
                          chain={chain}
                          isSelected={isSelected}
                          isDisabled={isPending}
                          onSelect={() => {
                            if (!isSelected) {
                              void settle(selectChain.mutateAsync({ chainId: chain.id }))
                            }
                          }}
                        />
                      </Fragment>
                    )
                  })}
              </UiListGroupSection>
            ))}
          </>
        )
      })()}
    </UiPage>
  )
}
