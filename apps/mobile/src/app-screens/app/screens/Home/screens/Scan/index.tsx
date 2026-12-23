import { isWalletConnectUri } from '@repo/walletconnect-transport'
import { useQuery } from '@tanstack/react-query'
import { type Href, router, useIsFocused } from 'expo-router'
import { Alert, Button, Spinner } from 'heroui-native'
import { ClipboardPasteIcon } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCameraPermission } from 'react-native-vision-camera'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { recipientText } from '@/app-screens/app/components/RecipientTextArea'
import { useReadTarget } from '@/app-screens/app/screens/Home/hooks/use-read-target'
import WalletSelectionGuard from '@/app-screens/components/WalletSelectionGuard'
import { usePasteFromClipboard } from '@/common/use-paste-from-clipboard'
import { logger } from '@/core/logging'
import { walletConnectStore } from '@/store/modules/walletconnect'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiQrScanner } from '@/ui/UiQrScanner'

const log = logger.child({ module: 'scan' })

/**
 * The wallet's one scanner: an address or a Lightning invoice goes on to Send, a WalletConnect
 * link to its dapp; anything else is said to be neither. Over the tabs, so the selection guard
 * wraps it here.
 */
export default function Scan() {
  return (
    <WalletSelectionGuard>
      <Scanner />
    </WalletSelectionGuard>
  )
}

function Scanner() {
  const { t } = useTranslation()
  const isFocused = useIsFocused()
  const permission = useCameraPermission()
  const paste = usePasteFromClipboard()
  const holdings = useQuery(walletQueries.holdings(useWalletSelection()))
  const readTarget = useReadTarget(holdings.data?.assets ?? [])
  const [isReading, setIsReading] = useState(false)
  const [issue, setIssue] = useState<string | null>(null)
  // One code at a time, also between two frames of one render.
  const isBusy = useRef(false)

  const take = async (scanned: string) => {
    if (isBusy.current) return

    const text = recipientText(scanned)

    if (isWalletConnectUri(text)) {
      isBusy.current = true
      walletConnectStore.pair(text)
      router.replace({ pathname: '/connect-dapp', params: { uri: text } })

      return
    }

    isBusy.current = true
    setIsReading(true)

    try {
      const target = await readTarget(undefined, text)

      if (target.rail === null) {
        setIssue(
          target.isUnreadable
            ? t("It isn't an address, a Lightning invoice or a WalletConnect link.")
            : target.issue,
        )

        return
      }

      const send: Href = {
        pathname: '/send',
        params: {
          recipient: text,
          continues: 'true',
          ...(target.rail === 'chain' && { assetId: target.holding.assetId }),
        },
      }

      // Opened by a link, the scanner has nothing under it to go back to.
      if (router.canGoBack()) {
        router.back()
        router.push(send)
      } else {
        router.replace(send, { withAnchor: true })
      }
    } catch (error) {
      log.error('Reading a scanned code failed', error)
      setIssue(t("Couldn't read the code. Try again."))
    } finally {
      isBusy.current = false
      setIsReading(false)
    }
  }

  return (
    <UiQrScanner.Screen
      permission={permission}
      isActive={isFocused}
      isPaused={isReading}
      hint={t('Address, Lightning invoice or dapp')}
      onScan={code => void take(code)}
      onError={error => log.error('Scanning a QR code failed', error)}
      onClose={() => {
        if (router.canGoBack()) router.back()
        else router.replace('/')
      }}
    >
      {issue !== null && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t("Can't read this code")}</Alert.Title>
            <Alert.Description>{issue}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      <Button
        variant='tertiary'
        size='lg'
        isDisabled={isReading}
        onPress={() => {
          void paste().then(text => (text === null ? undefined : take(text)))
        }}
      >
        {isReading && <Spinner size='sm' />}
        {!isReading && (
          <UiLucideIcon as={ClipboardPasteIcon} size={18} className='text-foreground' />
        )}
        <Button.Label>{isReading ? t('Checking…') : t('Paste')}</Button.Label>
      </Button>
    </UiQrScanner.Screen>
  )
}
