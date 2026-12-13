import { Link } from 'expo-router'
import { Card, PressableFeedback } from 'heroui-native'

import type { EffectDefinition } from '@/app-screens/app/screens/Effects/registry'

type EffectCardProps = {
  effect: EffectDefinition
}

export function EffectCard({ effect }: EffectCardProps) {
  return (
    <Link href={{ pathname: '/effects/[effectId]', params: { effectId: effect.id } }} asChild>
      <PressableFeedback>
        <Card className='gap-1'>
          <Card.Title>{effect.title}</Card.Title>
          <Card.Description>{effect.tagline}</Card.Description>
        </Card>
      </PressableFeedback>
    </Link>
  )
}
