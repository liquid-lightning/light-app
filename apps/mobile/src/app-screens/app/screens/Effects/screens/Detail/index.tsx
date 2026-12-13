import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { BottomSheet, type BottomSheetRef } from 'heroui-native'
import { useCallback, useRef } from 'react'
import { View } from 'react-native'

import { findEffect } from '@/app-screens/app/screens/Effects/registry'
import { logger } from '@/core/logging'
import { UiText } from '@/ui/UiText'

export default function EffectDetailScreen() {
  const { effectId } = useLocalSearchParams<'/effects/[effectId]'>()
  const effect = findEffect(effectId)
  const sheetRef = useRef<BottomSheetRef>(null)

  // The sheet is presented natively above every screen, so it follows this
  // screen's focus: away on another tab or a pushed screen, back on return.
  useFocusEffect(
    useCallback(() => {
      if (!effect) return

      sheetRef.current?.present().catch((error: unknown) => {
        logger.warn('Effect details sheet failed to present', { error })
      })

      return () => {
        sheetRef.current?.dismiss().catch((error: unknown) => {
          logger.warn('Effect details sheet failed to dismiss', { error })
        })
      }
    }, [effect]),
  )

  // The id comes from the URL, so it can arrive from a deep link pointing at an
  // effect that no longer exists.
  if (!effect) {
    return (
      <View className='bg-background flex-1 items-center justify-center gap-4 p-6'>
        <UiText variant='title-medium' className='text-foreground text-center'>
          No effect called “{effectId}”.
        </UiText>
        <Link href='/effects'>
          <UiText variant='body-small' className='text-accent'>
            Back to all effects
          </UiText>
        </Link>
      </View>
    )
  }

  const { Surface } = effect

  return (
    <View className='bg-background flex-1'>
      <Surface style={{ flex: 1 }} />

      {/* Rests at its header so the effect keeps the screen; dragged up for
          the details. Undimmed, so the effect stays interactive behind it. */}
      <BottomSheet ref={sheetRef} detents={['peek', 'auto']} dimmed={false} dismissible={false}>
        <BottomSheet.Content>
          <BottomSheet.Header isSticky className='gap-1'>
            <BottomSheet.Title>{effect.title}</BottomSheet.Title>
            <BottomSheet.Description>{effect.tagline}</BottomSheet.Description>
          </BottomSheet.Header>

          <BottomSheet.Body className='gap-3 pt-4'>
            <UiText variant='body-medium' className='text-muted'>
              {effect.description}
            </UiText>
            <View className='flex-row flex-wrap gap-2'>
              {effect.packages.map(name => (
                <View key={name} className='bg-surface rounded-full px-3 py-1'>
                  <UiText variant='label-small' className='text-accent'>
                    {name}
                  </UiText>
                </View>
              ))}
            </View>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    </View>
  )
}
