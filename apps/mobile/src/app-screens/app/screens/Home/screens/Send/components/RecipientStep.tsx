import { zodResolver } from '@hookform/resolvers/zod'
import type { PayableRequest } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useEffect, useEffectEvent, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningQueries } from '@/api/modules/lightning'
import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { RecipientEntry } from '@/app-screens/app/components/RecipientEntry'
import { recipientText } from '@/app-screens/app/components/RecipientTextArea'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { splitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { AssetSelect } from '@/app-screens/app/screens/Home/components/AssetSelect'
import { AssetTrigger } from '@/app-screens/app/screens/Home/components/AssetTrigger'
import { NetworkSelect } from '@/app-screens/app/screens/Home/components/NetworkSelect'
import {
  isOnlyOnLightning,
  positionOf,
  sharesCoinName,
} from '@/app-screens/app/screens/Home/holdings'
import { useAssetOption } from '@/app-screens/app/screens/Home/hooks/use-asset-option'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { useReadPayee } from '@/app-screens/app/screens/Home/hooks/use-read-payee'
import { type HeldPlace, type Token, tokenWith } from '@/app-screens/app/screens/Home/tokens'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

import { onlyAssetOf, sendPlacesOf } from '../send-places'

const formSchema = z.object({
  /** Null until a token is picked. */
  tokenId: z.string().nullable(),
  /** The token's asset on the network picked; null until one is. */
  assetId: z.string().nullable(),
  recipient: z.string(),
})

export type RecipientDraft = z.infer<typeof formSchema>

type Props = {
  /** The account's tokens, each network's native asset first; never empty. */
  tokens: readonly [Token, ...Token[]]
  draft: RecipientDraft
  /** The draft was read elsewhere (scanned) and only passes through here. */
  continuesOnMount: boolean
  onAddress: (
    target: { token: Token; place: HeldPlace; address: string; amount: string | undefined },
    draft: RecipientDraft,
  ) => void
  onLightningRequest: (
    target: { request: PayableRequest; lightningChain: ScopedChain },
    draft: RecipientDraft,
  ) => void
}

/**
 * What to send, on which network when the token is on several, and to whom: an address there, or
 * a Lightning request where Lightning is on. A pasted or scanned recipient goes on by itself; one
 * of another network or for another asset is refused, and picks nothing.
 */
export function RecipientStep({
  tokens,
  draft,
  continuesOnMount,
  onAddress,
  onLightningRequest,
}: Props) {
  const { t } = useTranslation()
  const { selected } = useWalletSelection()
  const { readOn, isForAnother } = useReadPayee()
  const amounts = useFormatAmount()
  const assetOptionOf = useAssetOption()
  const lightningChains = useLightningChains()
  const [isTurningOn, setIsTurningOn] = useState(false)
  const {
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(formSchema), defaultValues: draft })
  const [tokenId, assetId, recipient] = useWatch({
    control,
    name: ['tokenId', 'assetId', 'recipient'],
  })
  const token = tokens.find(({ id }) => id === tokenId)
  const places = token ? sendPlacesOf(token) : []
  const place = places.find(candidate => candidate.assetId === assetId)
  const lightning = lightningChains.find(
    ({ scopedChain }) => scopedChain.chain.id === place?.scopedChain.chain.id,
  )
  const isLightningOff = lightning?.isAvailable === true && lightning.status?.state === 'off'
  const looksLikeRequest = useQuery({
    // Read only once a network is picked and its Lightning is off.
    ...lightningQueries.looksLikeRequest(
      place?.scopedChain.scope ?? { accountGroupId: 'account-group:none', chainId: '' },
      recipient,
    ),
    enabled: place !== undefined && isLightningOff && recipient !== '',
  })
  const needsLightning = isLightningOff && looksLikeRequest.data === true

  const amountOf = (amount: string, part: HeldPlace) =>
    `${amounts.format(amount, part.holding)} ${amounts.unitOf(part.holding)}`

  const onSubmit = handleSubmit(async values => {
    if (!token || !place) return

    const { holding, scopedChain } = place
    const { symbol } = holding
    const fail = (message: string) => setError('recipient', { message })
    const reading = await readOn(scopedChain, values.recipient)

    switch (reading.kind) {
      // The page itself says so, and offers to turn it on.
      case 'lightning-off':
        return
      case 'request':
        onLightningRequest({ request: reading.request, lightningChain: scopedChain }, values)

        return
      case 'issue':
        if (!reading.isUnreadable) return fail(reading.issue)
        if (await isForAnother(scopedChain, values.recipient)) {
          return fail(t('This is for a different network.'))
        }

        return fail(
          lightning?.isEnabled
            ? t('Enter a valid address or Lightning invoice.')
            : t('Enter a valid address.'),
        )
      case 'address': {
        if (reading.assetId !== undefined && reading.assetId !== place.assetId) {
          return fail(t('This payment link asks for another asset.'))
        }
        // An address takes what the wallet itself holds.
        if (!positionOf(holding, 'onchain') || isOnlyOnLightning(holding)) {
          return fail(t('{{symbol}} is only on Lightning. Enter a Lightning invoice.', { symbol }))
        }

        const { address, amount } = reading

        onAddress({ token, place, address, amount }, values)
      }
    }
  })

  const take = (text: string) => {
    setValue('recipient', recipientText(text))
    clearErrors('recipient')
    void onSubmit()
  }

  // Nothing on this page was pressed: the scanner handed the recipient over with the navigation.
  const continueOnMount = useEffectEvent(() => {
    if (continuesOnMount) void onSubmit()
  })

  useEffect(() => continueOnMount(), [])

  const placeholder = (() => {
    if (place && isOnlyOnLightning(place.holding)) return t('Lightning invoice')

    return lightning?.isEnabled ? t('Address or Lightning invoice') : t('Address')
  })()

  return (
    <ActionPage
      className='gap-5'
      actions={(() => {
        if (recipient === '' || !place) return null

        if (needsLightning) {
          return (
            <Button size='lg' onPress={() => setIsTurningOn(true)}>
              {t('Turn on Lightning')}
            </Button>
          )
        }

        return (
          <UiButtonPending
            size='lg'
            isPending={isSubmitting}
            pendingLabel={t('Checking…')}
            onPress={() => void onSubmit()}
          >
            {t('Continue')}
          </UiButtonPending>
        )
      })()}
    >
      <Stack.Screen options={{ title: t('Send'), gestureEnabled: true, headerBackVisible: true }} />

      <View>
        <AssetSelect
          assets={tokens.map(assetOptionOf)}
          value={token?.lead.assetId}
          opensOnMount={!token}
          onChange={next => {
            const picked = tokenWith(tokens, next)

            if (!picked) return
            setValue('tokenId', picked.id)
            setValue('assetId', onlyAssetOf(picked) ?? null)
            clearErrors('recipient')
          }}
        >
          {openList => (
            <AssetTrigger
              holding={token?.lead}
              isUnpicked={!token}
              network={
                token &&
                sharesCoinName(
                  token.lead,
                  tokens.map(({ lead }) => lead),
                )
                  ? selected.find(({ chain }) => chain.id === token.lead.chainId)?.chain.name
                  : undefined
              }
              onPress={openList}
              isDisabled={isSubmitting}
            />
          )}
        </AssetSelect>
        {token && (
          <UiText variant='body-medium' className='text-muted text-center' numberOfLines={1}>
            {t('Balance: {{amount}}', {
              amount: `${amounts.format(token.total, token)} ${amounts.unitOf(token)}`,
            })}
          </UiText>
        )}
      </View>

      {token && places.length > 1 && (
        <View>
          <NetworkSelect
            // Another token starts with its own networks to pick from.
            key={token.id}
            title={t('Send on')}
            description={t('Use the same network as the recipient.')}
            networks={places.map(option => ({
              chain: option.scopedChain.chain,
              amount: amountOf(option.holding.total, option),
            }))}
            value={place?.scopedChain.chain.id ?? null}
            opensOnMount={!place}
            isDisabled={isSubmitting}
            onChange={chainId => {
              const next = places.find(({ scopedChain }) => scopedChain.chain.id === chainId)

              setValue('assetId', next?.assetId ?? null)
              clearErrors('recipient')
            }}
          />
          {place && <PlaceAmounts place={place} amountOf={amount => amountOf(amount, place)} />}
        </View>
      )}

      {place && (
        <Controller
          control={control}
          name='recipient'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <RecipientEntry
              ref={ref}
              title={t('Recipient')}
              placeholder={placeholder}
              value={value}
              onChange={onChange}
              onBlur={onBlur}
              onTake={take}
              error={error?.message}
              note={
                needsLightning && (
                  <View className='flex-row items-center gap-2 px-1'>
                    <UiLucideIcon as={ZapIcon} size={16} className='text-foreground' />
                    <UiText variant='body-medium' className='shrink'>
                      {t('Lightning invoice. Lightning is off.')}
                    </UiText>
                  </View>
                )
              }
              isDisabled={isSubmitting}
            />
          )}
        />
      )}
      <TurnOnLightningSheet
        isOpen={isTurningOn}
        onOpenChange={setIsTurningOn}
        networks={place ? [place.scopedChain] : []}
      />
    </ActionPage>
  )
}

/** What the picked network has: in the wallet for an address, in Lightning for an invoice. */
function PlaceAmounts({
  place: { holding },
  amountOf,
}: {
  place: HeldPlace
  amountOf: (amount: string) => string
}) {
  const { t } = useTranslation()
  const wallet = t('{{amount}} in wallet', {
    amount: amountOf(positionOf(holding, 'onchain')?.amount ?? '0'),
  })
  const lightning = splitOf(holding)?.lightning ?? '0'

  return (
    <UiText variant='body-medium' className='text-muted text-center' numberOfLines={1}>
      {lightning === '0'
        ? wallet
        : `${wallet} · ${t('{{amount}} in Lightning', { amount: amountOf(lightning) })}`}
    </UiText>
  )
}
