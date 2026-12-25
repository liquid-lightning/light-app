import { ListGroup } from 'heroui-native'
import type { LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiLinkButtonAccent from '@/ui/UiLinkButton/accent'

type Props = {
  icon: LucideIcon
  /** Whom or what the amount is for, shortened to one line. */
  title: string
  /** What it is: "Liquid address". */
  description: string
  isDisabled: boolean
  /** Back to where it was entered. */
  onChange: () => void
}

/** What was entered a step earlier, over the amount it is for, with the way back to change it. */
export function TargetCard({ icon, title, description, isDisabled, onChange }: Props) {
  const { t } = useTranslation()

  return (
    <ListGroup>
      {/* As one element, the row would hide its button from VoiceOver. */}
      <ListGroup.Item accessible={false}>
        <ListGroup.ItemPrefix>
          <UiDebossIcon icon={icon} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>{title}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix>
          <UiLinkButtonAccent size='sm' hitSlop={12} isDisabled={isDisabled} onPress={onChange}>
            {t('Change')}
          </UiLinkButtonAccent>
        </ListGroup.ItemSuffix>
      </ListGroup.Item>
    </ListGroup>
  )
}
