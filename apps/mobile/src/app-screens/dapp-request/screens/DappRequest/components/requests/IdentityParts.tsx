import { ListGroup } from 'heroui-native'
import { CircleUserIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { ConfirmationSection } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** The identity a request names: who it presents as, and which key. */
export function IdentitySection({ identity, index }: { identity: string; index: number }) {
  const { t } = useTranslation()
  const web = webIdentityOf(identity)
  const name = web === undefined ? identity : (web.user ?? t('Identity for this dapp'))
  const scope = (() => {
    if (web === undefined) return t('Key {{index}} for this identity', { index })
    if (web.path === undefined) return t('Key {{index}} for this dapp', { index })

    return t('Key {{index}} for this dapp · {{path}}', { index, path: web.path })
  })()

  return (
    <ConfirmationSection title={t('Identity')}>
      <ListGroup.Item>
        <ListGroup.ItemPrefix>
          <UiLucideIcon as={CircleUserIcon} size={20} className='text-muted' />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle selectable>{name}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription selectable>{scope}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
      </ListGroup.Item>
    </ConfirmationSection>
  )
}

/** A fingerprint in groups of four, easy to compare aloud. */
export function Fingerprint({ value }: { value: string }) {
  return (
    <UiText variant='body-medium' className='font-mono font-semibold tracking-wide' selectable>
      {value.match(/.{1,4}/gu)?.join(' ')}
    </UiText>
  )
}

/** Bytes that are not readable text, shown by their fingerprint. */
export function UnreadableText({ fingerprint }: { fingerprint: string }) {
  const { t } = useTranslation()

  return (
    <View className='gap-1'>
      <UiText variant='caption2' className='text-muted'>
        {t('Not readable text. The fingerprint:')}
      </UiText>
      <Fingerprint value={fingerprint} />
    </View>
  )
}

/** A web identity names the dapp's key, with an optional user and path; anything else is a plain name. */
function webIdentityOf(identity: string): { user?: string; path?: string } | undefined {
  try {
    const url = new URL(identity)

    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined

    return {
      user: url.username ? decodeURIComponent(url.username) : undefined,
      path: url.pathname === '/' ? undefined : url.pathname,
    }
  } catch {
    // Not a URL: the identity is a plain name.
    return undefined
  }
}
