import { zodResolver } from '@hookform/resolvers/zod'
import { isWalletConnectUri } from '@repo/walletconnect-transport'
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router'
import { Alert, FieldError, Label, Spinner, TextArea, TextField } from 'heroui-native'
import { type PropsWithChildren, type ReactNode, useCallback, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useCameraPermission } from 'react-native-vision-camera'
import { z } from 'zod'

import { logger } from '@/core/logging'
import { walletConnectStore } from '@/store/modules/walletconnect'
import { useAppPaddings } from '@/theme/utils'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiQrScanner } from '@/ui/UiQrScanner'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'connect-dapp' })

/** Connects a dapp over WalletConnect from a QR code, a pasted `wc:` URI or a deep link. */
export default function ConnectDapp() {
  const { t } = useTranslation()
  const status = walletConnectStore.useStore(state => state.status)
  // A deep link (`wc:…` or `lightspear://wc?uri=…`) lands here with its URI.
  const { uri } = useLocalSearchParams<'/connect-dapp'>()
  const linkedUri = typeof uri === 'string' ? uri : undefined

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

  if (status === 'starting') {
    return (
      <View className='bg-background flex-1 items-center justify-center gap-3'>
        <Spinner />
        <UiText variant='body-medium' className='text-muted'>
          {t('Starting WalletConnect…')}
        </UiText>
      </View>
    )
  }

  // Each link starts a fresh form, also when the screen is already open.
  return <PairingForm key={linkedUri} linkedUri={linkedUri} />
}

function Page({ footer, children }: PropsWithChildren<{ footer?: ReactNode }>) {
  const appPaddings = useAppPaddings()

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingTop: 16,
          paddingBottom: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        {children}
        {footer}
      </KeyboardAwareScrollView>
    </View>
  )
}

function Notice({ status, title }: { status: 'warning' | 'danger'; title: string }) {
  return (
    <Page>
      <Alert status={status}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{title}</Alert.Title>
        </Alert.Content>
      </Alert>
    </Page>
  )
}

const withoutWhitespace = (text: string) => text.replace(/\s/gu, '')

// A deep link starts its pairing where it arrives (`+native-intent`) and opens
// this form with the URI filled in; the progress comes from the store, and a
// pairing that succeeds, by link or by this form, leaves the screen.
function PairingForm({ linkedUri }: { linkedUri: string | undefined }) {
  const { t } = useTranslation()
  const pairing = walletConnectStore.useStore(state => state.pairing)
  const isFocused = useIsFocused()
  const cameraPermission = useCameraPermission()
  // Remounting the scanner lets it report the code it last scanned again.
  const [scannerKey, setScannerKey] = useState(0)
  const invalidLinkMessage = t('This is not a WalletConnect link.')

  const formSchema = useMemo(
    () =>
      z.object({
        uri: z.string().transform(withoutWhitespace).refine(isWalletConnectUri, invalidLinkMessage),
      }),
    [invalidLinkMessage],
  )

  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { uri: linkedUri ?? '' },
  })

  const uri = useWatch({ control, name: 'uri' })
  // The latest pairing counts here only while its URI is the one in the field.
  const shownPairing = pairing.state !== 'idle' && pairing.uri === uri ? pairing.state : 'idle'
  const isPending = isSubmitting || shownPairing === 'pending'
  // A link that is not a WalletConnect URI never started a pairing.
  const isLinkInvalid = linkedUri !== undefined && uri === linkedUri && !isWalletConnectUri(uri)
  const fieldError = errors.uri?.message ?? (isLinkInvalid ? invalidLinkMessage : undefined)

  // Paired, the dapp's proposal opens over the tabs. Only while focused: a
  // proposal already shown over this screen is not the one to dismiss.
  const isPaired = shownPairing === 'paired'
  useFocusEffect(
    useCallback(() => {
      if (!isPaired) return

      if (router.canGoBack()) router.back()
      else router.replace('/')
    }, [isPaired]),
  )

  // The scanner is the way in: ask for the camera as soon as the screen shows.
  const { canRequestPermission, requestPermission } = cameraPermission
  useFocusEffect(
    useCallback(() => {
      if (!canRequestPermission) return

      requestPermission().catch((error: unknown) => {
        log.error('Requesting the camera permission failed', error)
      })
    }, [canRequestPermission, requestPermission]),
  )

  const onSubmit = handleSubmit(values => walletConnectStore.pair(values.uri))

  return (
    <Page
      footer={
        <UiButtonPending
          isPending={isPending}
          isDisabled={uri === '' || isPending}
          onPress={() => void onSubmit()}
        >
          {isPending ? t('Connecting…') : t('Connect')}
        </UiButtonPending>
      }
    >
      {/* Paused while covered, by the dapp's proposal say; the scanner pauses in the background itself. */}
      <UiQrScanner
        key={scannerKey}
        permission={cameraPermission}
        isActive={isFocused}
        onScan={scanned => {
          // One link at a time: a code seen while a pairing runs does not start another.
          if (isPending) return

          setValue('uri', withoutWhitespace(scanned), {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
          })
          void onSubmit()
        }}
        className='bg-surface aspect-square w-full rounded-3xl'
      >
        <View className='absolute inset-x-0 bottom-0 items-center p-4'>
          <View className='bg-background/80 rounded-full px-4 py-2'>
            <UiText variant='body-medium' className='text-center'>
              {t('Point the camera at a QR code.')}
            </UiText>
          </View>
        </View>
      </UiQrScanner>

      <Controller
        control={control}
        name='uri'
        render={({ field: { value, onChange, onBlur, ref } }) => (
          <TextField isDisabled={isPending} isInvalid={fieldError !== undefined}>
            <Label>{t('Or paste the WalletConnect link')}</Label>
            <TextArea
              ref={ref}
              value={value}
              onChangeText={text => {
                const next = withoutWhitespace(text)
                // A cleared field starts over, so the scanner takes any code again.
                if (next === '' && value !== '') setScannerKey(key => key + 1)
                onChange(next)
              }}
              onBlur={onBlur}
              onSubmitEditing={() => void onSubmit()}
              placeholder='wc:…'
              autoCapitalize='none'
              autoCorrect={false}
              spellCheck={false}
              submitBehavior='blurAndSubmit'
              returnKeyType='done'
            />
            <FieldError>{fieldError}</FieldError>
          </TextField>
        )}
      />

      {shownPairing === 'failed' && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t("Couldn't connect to the dapp.")}</Alert.Title>
            <Alert.Description>
              {t('The link may have expired. Get a new one from the dapp and try again.')}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </Page>
  )
}
