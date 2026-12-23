import type { LightningFaucet } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, ListGroup, SkeletonGroup, Surface } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useNow } from '@/app-screens/app/hooks/use-now'
import { CopyCard } from '@/common/CopyCard'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import UiButtonPending from '@/ui/UiButton/pending'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// The countdown ticks every second.
const SECOND_MS = 1_000

const pad = (value: number) => String(value).padStart(2, '0')

/** light-app's countdown: "1d 02:03:04" / "02:03:04" / "03:04" (`SheetHost.kt:325`). */
function countdownOf(totalSeconds: number) {
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const clock = `${pad(minutes)}:${pad(seconds)}`

  if (days > 0) return { days, clock: `${pad(hours)}:${clock}` }

  return { days, clock: hours > 0 ? `${pad(hours)}:${clock}` : clock }
}

/** One asset's faucet: what a claim gives, how often, and the claim. */
export function FaucetPanel({ asset }: { asset: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const faucet = useQuery(lightningQueries.faucet(scope, asset.assetId))
  const errorMessage = useLightningErrorMessage()

  if (!faucet.data && faucet.isError) {
    return (
      <UiEmptyError
        title={t("Couldn't load the faucet")}
        description={errorMessage.ofError(
          faucet.error,
          t('Something went wrong while reading the faucet. Try again.'),
        )}
        onRetry={() => void faucet.refetch()}
      />
    )
  }
  if (!faucet.data) {
    return (
      <UiSkeleton label={t('Loading faucet…')}>
        <FaucetPanelSkeleton />
      </UiSkeleton>
    )
  }
  if (!faucet.data.enabled) {
    return (
      <UiEmptyNoData
        title={t("There's no faucet for {{symbol}} right now.", { symbol: asset.symbol })}
      />
    )
  }

  return <EnabledFaucet asset={asset} faucet={faucet.data} />
}

/** A faucet while it loads: what a claim gives, its details and the claim. Inside `UiSkeleton`. */
export function FaucetPanelSkeleton() {
  return (
    <>
      <View className='items-center gap-1'>
        <SkeletonGroup.Item className='h-11 w-40 rounded-lg' />
        <UiSkeleton.Line className='w-16' isSmall />
      </View>
      <UiSkeleton.List rows={3} />
      <UiSkeleton.Button />
    </>
  )
}

function EnabledFaucet({
  asset,
  faucet,
}: {
  asset: LightningDisplayAsset
  faucet: LightningFaucet
}) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  // A refused claim leaves the faucet read again in the cache, so its wait shows.
  const claim = useMutation(lightningMutations.claimFaucet(scope))
  const now = useNow(SECOND_MS)

  const intervalText = (() => {
    const seconds = faucet.intervalSecs

    if (seconds > 0 && seconds % 86_400 === 0) return t('every {{n}}d', { n: seconds / 86_400 })
    if (seconds > 0 && seconds % 3_600 === 0) return t('every {{n}}h', { n: seconds / 3_600 })
    if (seconds > 0 && seconds % 60 === 0) return t('every {{n}}m', { n: seconds / 60 })

    return t('every {{n}}s', { n: seconds })
  })()

  const waitSeconds =
    faucet.unlimited || faucet.nextClaimAt === null
      ? 0
      : Math.ceil((faucet.nextClaimAt - now) / SECOND_MS)
  // The faucet cannot pay a full claim: nothing to press.
  const isTooLittle = faucet.balance !== null && BigInt(faucet.balance) < BigInt(faucet.amount)
  const claimed = claim.data?.status === 'claimed' ? claim.data.claim : null

  const failure = (() => {
    if (claim.data?.status === 'refused') {
      return errorMessage.ofCode(claim.data.code, t("The faucet didn't send this claim."))
    }
    if (claim.error) {
      return errorMessage.ofError(claim.error, t("Couldn't claim from the faucet. Try again."))
    }

    return null
  })()

  return (
    <View className='gap-6'>
      <View className='items-center gap-1'>
        <UiText variant='display-small'>{format(faucet.amount, asset, { hideable: false })}</UiText>
        <UiText variant='caption2' className='text-muted'>
          {t('per claim')}
        </UiText>
      </View>

      <ListGroup>
        <DetailRow
          label={t('Faucet balance')}
          value={format(faucet.balance, asset, { hideable: false })}
        />
        <DetailRow
          label={t('Claims')}
          value={faucet.unlimited ? t('unlimited for this node') : intervalText}
        />
        <DetailRow
          label={t('Sent to')}
          value={asset.isNative ? t('Lightning wallet') : t('Asset wallet')}
        />
      </ListGroup>

      {claimed && (
        <View className='gap-2'>
          <Alert status='success'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>
                {t('Sent {{amount}} ✓', {
                  amount: format(claimed.amount, asset, { hideable: false }),
                })}
              </Alert.Title>
            </Alert.Content>
          </Alert>
          <CopyCard
            label={t('Transaction ID')}
            value={claimed.txid}
            copiedMessage={t('Transaction ID copied')}
          />
        </View>
      )}

      {failure !== null && <MutationErrorAlert message={failure} />}

      {(() => {
        if (waitSeconds > 0) {
          const { days, clock } = countdownOf(waitSeconds)

          return (
            <Surface className='items-center gap-1 py-4'>
              <UiText variant='caption2' className='text-muted'>
                {t('Next claim in')}
              </UiText>
              <UiText variant='title-large' className='font-mono'>
                {days > 0 ? t('{{days}}d {{clock}}', { days, clock }) : clock}
              </UiText>
            </Surface>
          )
        }

        return (
          <View className='gap-3'>
            {isTooLittle && (
              <Alert status='warning'>
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{t('The faucet has less than one claim left.')}</Alert.Title>
                </Alert.Content>
              </Alert>
            )}
            <UiButtonPending
              isPending={claim.isPending}
              pendingLabel={t('Sending…')}
              isDisabled={isTooLittle}
              onPress={() => claim.mutate(asset.assetId)}
            >
              {(() => {
                if (isTooLittle) return t('Not enough in the faucet')

                return t('Get {{amount}}', {
                  amount: format(faucet.amount, asset, { hideable: false }),
                })
              })()}
            </UiButtonPending>
          </View>
        )
      })()}
    </View>
  )
}
