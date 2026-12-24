import type { AccountGroupId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { DappRow, useConnectedDapps } from '@/common/ConnectedDapps'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupSection from '@/ui/UiListGroup/section'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import { UiSkeleton } from '@/ui/UiSkeleton'

// More than this are behind "All dapps".
const PREVIEW_SIZE = 3

/** The first dapps connected to the account, and the way to the rest. */
export function AccountDapps({ accountGroupId }: { accountGroupId: AccountGroupId }) {
  const { t } = useTranslation()
  const { dappSessions, dapps } = useConnectedDapps(accountGroupId)

  return (
    <UiListGroupSection title={t('Connected dapps')}>
      {(() => {
        if (!dapps && dappSessions.isPending) {
          return (
            <UiSkeleton label={t('Loading connected dapps')} className='gap-0'>
              <UiSkeleton.Rows
                rows={PREVIEW_SIZE}
                prefix='avatar'
                hasDescription
                suffixLines={0}
                hasSeparators
              />
            </UiSkeleton>
          )
        }

        if (!dapps) {
          return (
            <UiEmptyError
              title={t("Couldn't load connected dapps")}
              description={t('Try again in a moment.')}
              onRetry={() => void dappSessions.refetch()}
              isRetrying={dappSessions.isFetching}
            />
          )
        }

        if (dapps.length === 0) {
          return (
            <ListGroup.Item>
              <UiEmptyNoData
                title={t('No connected dapps')}
                description={t('Dapps you connect to this account show here.')}
              />
            </ListGroup.Item>
          )
        }

        return (
          <>
            {dapps.slice(0, PREVIEW_SIZE).map((dapp, index) => (
              <Fragment key={dapp.sessionId}>
                {index > 0 && <Separator />}
                <DappRow
                  dapp={dapp}
                  href={{
                    pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
                    params: { accountGroupId, sessionId: dapp.sessionId },
                  }}
                />
              </Fragment>
            ))}
            {dapps.length > PREVIEW_SIZE && (
              <>
                <Separator />
                <Link
                  href={{
                    pathname: '/settings/account/[accountGroupId]/connected-dapps',
                    params: { accountGroupId },
                  }}
                  asChild
                >
                  <UiListGroupValueItem title={t('All dapps')} value={String(dapps.length)} />
                </Link>
              </>
            )}
          </>
        )
      })()}
    </UiListGroupSection>
  )
}
