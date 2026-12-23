import { isWalletConnectUri } from '@repo/walletconnect-transport'
import { router, useLocalSearchParams } from 'expo-router'
import { Alert, Spinner } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletConnectStore } from '@/store/modules/walletconnect'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

/**
 * How the pairing with a dapp goes, from its WalletConnect link (`uri`): scanned or pasted in the
 * scanner, or opened as a deep link (`wc:…` or `lightspear://wc?uri=…`). The pairing starts where
 * the link arrives; one that succeeds closes the page (the root layout's guard).
 */
export default function ConnectDapp() {
  const { t } = useTranslation()
  const status = walletConnectStore.useStore(state => state.status)
  const pairing = walletConnectStore.useStore(state => state.pairing)
  const { uri } = useLocalSearchParams<'/connect-dapp'>()

  if (status === 'unconfigured') {
    return <Notice status='warning' title={t('WalletConnect is not configured in this build.')} />
  }

  if (status === 'failed') {
    return (
      <Notice
        status='danger'
        title={t("WalletConnect couldn't start. Restart the app to try again.")}
      />
    )
  }

  const scanAgain = {
    onRetry: () => router.replace('/scan'),
    retryLabel: t('Scan again'),
  }

  if (typeof uri !== 'string' || !isWalletConnectUri(uri)) {
    return (
      <UiPage isCentered>
        <UiEmptyError title={t('This is not a WalletConnect link.')} {...scanAgain} />
      </UiPage>
    )
  }

  if (pairing.state === 'failed' && pairing.uri === uri) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't connect to the dapp.")}
          description={t('The link may have expired. Get a new one from the dapp and try again.')}
          {...scanAgain}
        />
      </UiPage>
    )
  }

  return (
    <View className='bg-background flex-1 items-center justify-center gap-3'>
      <Spinner />
      <UiText variant='body-medium' className='text-muted'>
        {status === 'starting' ? t('Starting WalletConnect…') : t('Connecting…')}
      </UiText>
    </View>
  )
}

function Notice({ status, title }: { status: 'warning' | 'danger'; title: string }) {
  return (
    <UiPage>
      <Alert status={status}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{title}</Alert.Title>
        </Alert.Content>
      </Alert>
    </UiPage>
  )
}
