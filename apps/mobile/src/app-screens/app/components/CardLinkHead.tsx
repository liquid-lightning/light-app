import { type Href, Link } from 'expo-router'
import { Card, PressableFeedback } from 'heroui-native'
import { ChevronRightIcon } from 'lucide-react-native'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'

type Props = {
  title: string
  /** The page that continues the card; not a link while it is not known yet. */
  href?: Href
  /** What it opens, for a screen reader. */
  hint: string
}

/** The head of a card that previews a page: its title and a chevron to that page. */
export function CardLinkHead({ title, href, hint }: Props) {
  const head = (
    <Card.Header className='flex-row items-center justify-between'>
      <Card.Title>{title}</Card.Title>
      <UiLucideIcon as={ChevronRightIcon} size={18} className='text-muted' />
    </Card.Header>
  )

  if (href === undefined) return head

  return (
    <Link href={href} asChild>
      <PressableFeedback accessibilityRole='link' accessibilityHint={hint}>
        {head}
      </PressableFeedback>
    </Link>
  )
}
