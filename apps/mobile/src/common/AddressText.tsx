import { cn } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

/** How much of an address's ends people compare. */
export const ADDRESS_EDGE = 8

type Props = {
  address: string
  className?: string
}

/** A whole address to read and compare: its ends stand out, and it can be selected. */
export function AddressText({ address, className }: Props) {
  return (
    <UiText variant='body-medium' className={cn('text-muted font-mono', className)} selectable>
      <UiText variant='body-medium' className='font-mono font-semibold'>
        {address.slice(0, ADDRESS_EDGE)}
      </UiText>
      {address.slice(ADDRESS_EDGE, -ADDRESS_EDGE)}
      <UiText variant='body-medium' className='font-mono font-semibold'>
        {address.slice(-ADDRESS_EDGE)}
      </UiText>
    </UiText>
  )
}
