import { CHAIN_FAMILIES } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Stack } from 'expo-router'
import { Button, ListGroup, Separator } from 'heroui-native'
import { GlobeIcon, PlusIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { familyUi, networkKindLabel } from '@/common/chain-families'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** The networks of every family, built-in and custom, one group per family; each opens its settings. */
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

        // Every family's built-in networks are always there.
        return (
          <UiPage>
            {CHAIN_FAMILIES.map(family => (
              <UiListGroupSection key={family} title={familyUi(family).name}>
                {data.chains
                  .filter(chain => chain.family === family)
                  .map((chain, index) => (
                    <Fragment key={chain.id}>
                      {index > 0 && <Separator />}
                      <Link
                        href={{
                          pathname: '/settings/networks/[chainId]',
                          params: { chainId: chain.id },
                        }}
                        asChild
                      >
                        <UiListGroupPressableItem>
                          <ListGroup.ItemPrefix>
                            <UiLucideIcon as={GlobeIcon} size={20} className='text-accent' />
                          </ListGroup.ItemPrefix>
                          <ListGroup.ItemContent>
                            <ListGroup.ItemTitle>{chain.name}</ListGroup.ItemTitle>
                            <ListGroup.ItemDescription>
                              {networkKindLabel(chain, t)}
                            </ListGroup.ItemDescription>
                          </ListGroup.ItemContent>
                          <ListGroup.ItemSuffix />
                        </UiListGroupPressableItem>
                      </Link>
                    </Fragment>
                  ))}
              </UiListGroupSection>
            ))}
          </UiPage>
        )
      })()}
    </>
  )
}
