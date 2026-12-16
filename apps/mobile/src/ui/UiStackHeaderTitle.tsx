import { UiText } from '@/ui/UiText'

type Props = {
  /** The screen's title, as the navigator passes it. */
  children: string
}

/**
 * A stack header's title drawn with the app's text and theme, so it follows
 * the active theme like every other text instead of the native default.
 * Pass it as the stack's `headerTitle` screen option.
 */
export function UiStackHeaderTitle({ children }: Props) {
  return (
    <UiText variant='title-medium' numberOfLines={1}>
      {children}
    </UiText>
  )
}
