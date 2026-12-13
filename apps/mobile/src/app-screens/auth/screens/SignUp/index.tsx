import { zodResolver } from '@hookform/resolvers/zod'
import { Button, FieldError, InputGroup, Label, TextField } from 'heroui-native'
import { EyeIcon, EyeOffIcon, MailIcon, UserIcon } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import {
  KeyboardAwareScrollView,
  KeyboardController,
  KeyboardStickyView,
} from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { z } from 'zod'

import { emitter } from '@/core'
import { logger } from '@/core/logging'
import { authStore } from '@/store/modules/auth'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

const log = logger.child({ module: 'sign-up' })

// Space kept between the focused input and the sticky footer above the keyboard.
const FOCUSED_INPUT_GAP = 16

export default function SignUp() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()

  const [showPassword, setShowPassword] = useState(false)
  const [footerHeight, setFooterHeight] = useState(0)

  const signIn = authStore.useSignIn()

  // Built here rather than at module scope: validation messages are copy, and
  // a module-level schema would hold whichever locale was active on import.
  const signUpSchema = useMemo(
    () =>
      z.object({
        email: z.email(t('Enter a valid email')),
        password: z.string().min(8, t('Password must be at least 8 characters')),
      }),
    [t],
  )

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<z.infer<typeof signUpSchema>>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '' },
  })

  // TODO: no backend yet — the credentials above are validated but unused. The
  // account is currently just the device's signing key.
  const onSubmit = handleSubmit(async () => {
    try {
      await signIn()
    } catch (error) {
      log.error('Sign in failed', error)

      void emitter.emit('error', {
        message: t('Could not create your signing key. Please try again.'),
      })
    }
  })

  // The container keeps the bottom safe area while the keyboard is closed. Once
  // it opens, the footer rests on the keyboard, which already covers that area.
  const stickyOffset = { closed: 0, opened: insets.bottom }

  return (
    <View style={{ paddingBottom: insets.bottom }} className='bg-background flex-1'>
      {/* The sticky footer sits on top of the keyboard, so a focused input has to
          stay above the footer, not just above the keyboard. */}
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps='handled'
        bottomOffset={footerHeight + FOCUSED_INPUT_GAP}
        contentContainerStyle={{
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
          flexGrow: 1,
        }}
        style={{ flex: 1 }}
      >
        <View className='mt-10 gap-6'>
          {/* Title Section */}
          <View className='items-center'>
            <View className='bg-accent/10 mb-4 rounded-3xl p-4'>
              <UiLucideIcon as={UserIcon} className='text-accent' size={32} />
            </View>

            <UiText variant='headline-small' className='text-foreground mb-1 text-center'>
              {t('Create Account')}
            </UiText>

            <UiText variant='body-small' className='text-muted max-w-64 text-center'>
              {t('Enter your details to get started')}
            </UiText>
          </View>

          {/* Form Section */}
          <View className='mt-8 gap-4'>
            <Controller
              control={control}
              name='email'
              render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                <TextField isInvalid={!!error}>
                  <Label>{t('Email')}</Label>
                  <InputGroup>
                    <InputGroup.Prefix isDecorative>
                      <UiLucideIcon as={MailIcon} className='text-muted' size={20} />
                    </InputGroup.Prefix>
                    <InputGroup.Input
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      placeholder={t('your@email.com')}
                      keyboardType='email-address'
                      autoCapitalize='none'
                      autoComplete='email'
                      returnKeyType='next'
                      submitBehavior='submit'
                      onSubmitEditing={() => KeyboardController.setFocusTo('next')}
                    />
                  </InputGroup>
                  <FieldError>{error?.message}</FieldError>
                </TextField>
              )}
            />

            <Controller
              control={control}
              name='password'
              render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                <TextField isInvalid={!!error}>
                  <Label>{t('Password')}</Label>
                  <InputGroup>
                    <InputGroup.Input
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      placeholder={t('Enter your password')}
                      secureTextEntry={!showPassword}
                      autoCapitalize='none'
                      autoComplete='new-password'
                      returnKeyType='done'
                      onSubmitEditing={() => void onSubmit()}
                    />
                    <InputGroup.Suffix>
                      <Pressable
                        role='button'
                        accessibilityLabel={showPassword ? t('Hide password') : t('Show password')}
                        hitSlop={12}
                        onPress={() => setShowPassword(!showPassword)}
                      >
                        <UiLucideIcon
                          as={showPassword ? EyeOffIcon : EyeIcon}
                          className='text-muted'
                          size={20}
                        />
                      </Pressable>
                    </InputGroup.Suffix>
                  </InputGroup>
                  <FieldError>{error?.message}</FieldError>
                </TextField>
              )}
            />
          </View>
        </View>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={stickyOffset}>
        <View
          onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
          style={{
            paddingLeft: appPaddings.left,
            paddingRight: appPaddings.right,
          }}
          className='bg-background w-full pt-4 pb-2'
        >
          <Button size='lg' onPress={() => void onSubmit()} isDisabled={isSubmitting}>
            {t('Create Account')}
          </Button>
        </View>
      </KeyboardStickyView>
    </View>
  )
}
