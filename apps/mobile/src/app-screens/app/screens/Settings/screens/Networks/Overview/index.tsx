import { type ChainRecord, type ChainsState, isTestChain } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { ControlField, Description, Label, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection, walletMutations, walletQueries } from '@/api/modules/wallet'
import { inNetworkOrder } from '@/app-screens/app/hooks/use-lightning-chains'
import { familyUi } from '@/common/chain-families'
import { emitter } from '@/core'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'

import { ChainsLoader } from '../components/ChainsLoader'

/** Which networks Home shows: the main ones or the test ones, never both, each turned on or off. */
export default function NetworksOverview() {
  return <ChainsLoader>{chains => <Networks state={chains} />}</ChainsLoader>
}

function Networks({ state }: { state: ChainsState }) {
  const { t } = useTranslation()
  const setTestNetworks = useMutation(walletMutations.setTestNetworks())
  const setChainShown = useMutation(walletMutations.setChainShown())
  const isPending = setTestNetworks.isPending || setChainShown.isPending
  // The switch moves with the press, before the wallet has.
  const isTest = setTestNetworks.isPending ? setTestNetworks.variables.isTest : state.isTest

  const settle = async (switching: Promise<ChainsState>) => {
    try {
      await switching
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the network. Try again.") })
    }
  }

  return (
    <>
      <ListGroup>
        <UiControlFieldListItem
          isSelected={isTest}
          onSelectedChange={next => {
            if (!isPending) void settle(setTestNetworks.mutateAsync({ isTest: next }))
          }}
        >
          <View className='flex-1'>
            <Label>{t('Test networks')}</Label>
            <Description>{t('Show test coins on Home instead of your real balance.')}</Description>
          </View>
          <ControlField.Indicator />
        </UiControlFieldListItem>
      </ListGroup>

      {state.isTest === isTest && (
        <UiListGroupSection title={t('Show on Home')}>
          {inNetworkOrder(state.chains)
            .filter(chain => isTestChain(chain.id) === isTest)
            .map((chain, index) => {
              const isShown = state.selected.includes(chain.id)

              return (
                <Fragment key={chain.id}>
                  {index > 0 && <Separator />}
                  <NetworkSwitch
                    chain={chain}
                    isShown={isShown}
                    // Home always has a network to show.
                    isDisabled={isPending || (isShown && state.selected.length === 1)}
                    onShownChange={next =>
                      void settle(setChainShown.mutateAsync({ chainId: chain.id, isShown: next }))
                    }
                  />
                </Fragment>
              )
            })}
        </UiListGroupSection>
      )}

      <ListGroup>
        <Link href='/settings/networks/all' asChild>
          <UiListGroupPressableItem>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{t('All networks')}</ListGroup.ItemTitle>
              <ListGroup.ItemDescription>
                {t('Servers and custom networks')}
              </ListGroup.ItemDescription>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix />
          </UiListGroupPressableItem>
        </Link>
      </ListGroup>
    </>
  )
}

type SwitchProps = {
  chain: ChainRecord
  isShown: boolean
  isDisabled: boolean
  onShownChange: (isShown: boolean) => void
}

function NetworkSwitch({ chain, isShown, isDisabled, onShownChange }: SwitchProps) {
  const { t } = useTranslation()
  const familyName = familyUi(chain.family).name
  const { accountGroup } = useWalletSelection()
  // Turned off, its money is still there and out of the balance.
  const heldCount = useQuery({
    ...walletQueries.heldCount({ accountGroupId: accountGroup.id, chainId: chain.id }),
    enabled: !isShown,
  }).data

  return (
    <UiControlFieldListItem
      isSelected={isShown}
      isDisabled={isDisabled}
      onSelectedChange={onShownChange}
    >
      <View className='flex-1'>
        <Label>
          <Label.Text numberOfLines={1}>{chain.name}</Label.Text>
        </Label>
        {/* A name the person gave may not say what the network is of. */}
        {!chain.name.toLowerCase().includes(familyName.toLowerCase()) && (
          <Description>{familyName}</Description>
        )}
        {!isShown && heldCount !== undefined && heldCount > 0 && (
          <Description>
            {t('{{count}} token here is not counted on Home.', { count: heldCount })}
          </Description>
        )}
      </View>
      <ControlField.Indicator />
    </UiControlFieldListItem>
  )
}
