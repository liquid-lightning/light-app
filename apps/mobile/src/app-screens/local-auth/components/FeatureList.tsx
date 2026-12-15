import { ListGroup, Separator } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { Fragment } from 'react'

import { UiIconBadge } from '@/ui/UiIconBadge'

type Feature = {
  icon: LucideIcon
  title: string
  description: string
}

/** What a local auth method gives the user: a read-only list, not actions. */
export function FeatureList({ features }: { features: Feature[] }) {
  return (
    <ListGroup>
      {features.map((feature, index) => (
        <Fragment key={feature.title}>
          {index > 0 && <Separator />}
          <ListGroup.Item>
            <ListGroup.ItemPrefix>
              <UiIconBadge icon={feature.icon} size={22} className='rounded-xl p-3' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>{feature.title}</ListGroup.ItemTitle>
              <ListGroup.ItemDescription>{feature.description}</ListGroup.ItemDescription>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </Fragment>
      ))}
    </ListGroup>
  )
}
