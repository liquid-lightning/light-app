import { Button, Separator, Switch } from 'heroui-native'
import { MapIcon, MinusIcon, PlusIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

type TripPageProps = {
  /** Called after every change, so the carousel recaptures the page. */
  onChange: () => void
}

const MIN_TRAVELLERS = 1
const MAX_TRAVELLERS = 6

/**
 * A page of ordinary controls between the photos: proof that pages are live
 * views at rest, and that a turn shows whatever state they were left in.
 */
export function TripPage({ onChange }: TripPageProps) {
  const [offlineMaps, setOfflineMaps] = useState(true)
  const [travellers, setTravellers] = useState(2)
  const [isBooked, setIsBooked] = useState(false)

  const changeTravellers = (delta: number) => {
    setTravellers(count => Math.min(MAX_TRAVELLERS, Math.max(MIN_TRAVELLERS, count + delta)))
    onChange()
  }

  return (
    <View className='bg-surface flex-1 justify-between p-6'>
      <View className='gap-1'>
        <UiText variant='caption2' className='text-muted uppercase'>
          Weekend trip
        </UiText>
        <UiText variant='headline-small' className='text-foreground'>
          Kyoto
        </UiText>
        <UiText variant='body-small' className='text-muted'>
          Fri 13 – Sun 15 November
        </UiText>
      </View>

      <View className='gap-4'>
        <View className='flex-row items-center gap-3'>
          <UiLucideIcon as={MapIcon} size={20} className='text-accent' />
          <View className='flex-1'>
            <UiText variant='body-medium' className='text-foreground font-semibold'>
              Offline maps
            </UiText>
            <UiText variant='caption2' className='text-muted'>
              {offlineMaps ? 'Downloaded, 214 MB' : 'Streamed when online'}
            </UiText>
          </View>
          <Switch
            isSelected={offlineMaps}
            onSelectedChange={selected => {
              setOfflineMaps(selected)
              onChange()
            }}
          />
        </View>

        <Separator />

        <View className='flex-row items-center gap-3'>
          <View className='flex-1'>
            <UiText variant='body-medium' className='text-foreground font-semibold'>
              Travellers
            </UiText>
            <UiText variant='caption2' className='text-muted'>
              Up to {MAX_TRAVELLERS} per booking
            </UiText>
          </View>
          <Button
            size='sm'
            variant='secondary'
            isIconOnly
            isDisabled={travellers <= MIN_TRAVELLERS}
            accessibilityLabel='Fewer travellers'
            onPress={() => changeTravellers(-1)}
          >
            <UiLucideIcon as={MinusIcon} size={16} className='text-foreground' />
          </Button>
          <UiText variant='title-medium' className='text-foreground w-6 text-center'>
            {travellers}
          </UiText>
          <Button
            size='sm'
            variant='secondary'
            isIconOnly
            isDisabled={travellers >= MAX_TRAVELLERS}
            accessibilityLabel='More travellers'
            onPress={() => changeTravellers(1)}
          >
            <UiLucideIcon as={PlusIcon} size={16} className='text-foreground' />
          </Button>
        </View>
      </View>

      <Button
        variant={isBooked ? 'secondary' : 'primary'}
        onPress={() => {
          setIsBooked(booked => !booked)
          onChange()
        }}
      >
        {isBooked ? 'Booked — tap to cancel' : `Book for ${travellers}`}
      </Button>
    </View>
  )
}
