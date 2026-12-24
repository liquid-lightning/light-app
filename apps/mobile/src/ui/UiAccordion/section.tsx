import { Accordion } from 'heroui-native'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

// The one item's value: a section folds a single block.
const SECTION = 'section'

type RootProps = {
  /** Open at first, when uncontrolled. */
  defaultOpen?: boolean
  /** Controlled: whether the section is open, with `onOpenChange`. */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
  /** On a card of its own, for a section among a page's cards and fields. */
  isCard?: boolean
  className?: string
  /** The section's `Trigger` and `Content`. */
  children: ReactNode
}

/** A single collapsible section of a page, such as "Details". */
function UiAccordionSection({
  defaultOpen = false,
  isOpen,
  onOpenChange,
  isCard = false,
  className,
  children,
}: RootProps) {
  return (
    <Accordion
      selectionMode='single'
      variant={isCard ? 'surface' : 'default'}
      className={className}
      defaultValue={defaultOpen ? SECTION : undefined}
      {...(isOpen !== undefined && { value: isOpen ? SECTION : '' })}
      onValueChange={(value: string | undefined) => onOpenChange?.(value === SECTION)}
    >
      <Accordion.Item value={SECTION}>{children}</Accordion.Item>
    </Accordion>
  )
}

const TRIGGER_VARIANTS = {
  title: { trigger: undefined, text: 'title-small', title: 'flex-1' },
  label: { trigger: 'gap-2 px-1', text: 'label-medium', title: 'text-muted flex-1 uppercase' },
} as const

type TriggerProps = {
  title: string
  /** Shown before the indicator, such as a count of what is inside. */
  summary?: string
  /** A heading (`title`), or a quieter label over a group of details (`label`). */
  variant?: 'title' | 'label'
}

function UiAccordionSectionTrigger({ title, summary, variant = 'title' }: TriggerProps) {
  const styles = TRIGGER_VARIANTS[variant]

  return (
    <Accordion.Trigger className={styles.trigger}>
      <UiText variant={styles.text} className={styles.title}>
        {title}
      </UiText>
      {summary !== undefined && (
        <UiText variant='body-small' className='text-muted'>
          {summary}
        </UiText>
      )}
      <Accordion.Indicator />
    </Accordion.Trigger>
  )
}

/** The folded block; its children are spaced by `gap-4` unless `className` says otherwise. */
function UiAccordionSectionContent({
  className,
  ...rest
}: ComponentProps<typeof Accordion.Content>) {
  return <Accordion.Content {...rest} className={cn('gap-4', className)} />
}

UiAccordionSection.Trigger = UiAccordionSectionTrigger
UiAccordionSection.Content = UiAccordionSectionContent

export default UiAccordionSection
