import { Chip, Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { useAppPaddings } from '@/theme/utils'
import { UiText } from '@/ui/UiText'

import { CreateAccountForm } from './components/CreateAccountForm'
import { ImportAccountForm } from './components/ImportAccountForm'

type Mode = 'create' | 'import'

/** Adds an account: the next one of this wallet, or one from another recovery phrase. */
export default function AddAccount() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const [mode, setMode] = useState<Mode>('create')

  const helperText =
    mode === 'create'
      ? t("Creates the next account from this wallet's recovery phrase.")
      : t('Adds an account from a different recovery phrase.')

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        // The system insets the content by the header, the safe area and the tab bar.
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
        <Tabs
          value={mode}
          onValueChange={value => setMode(value === 'import' ? 'import' : 'create')}
        >
          <Tabs.List>
            <Tabs.Indicator />
            <Tabs.Trigger value='create'>
              <Tabs.Label>{t('Create')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='import'>
              <Tabs.Label>{t('Import')}</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs>

        <UiText variant='body-medium' className='text-muted'>
          {helperText}
        </UiText>

        <View className='flex-row items-center justify-between gap-3'>
          <UiText variant='body-medium' className='text-foreground'>
            {t('Account type')}
          </UiText>
          {/* The network's name, not translated. */}
          <Chip size='sm'>Liquid</Chip>
        </View>

        {/* Each mode owns its form, so switching starts the other one fresh. */}
        {mode === 'create' && <CreateAccountForm />}
        {mode === 'import' && <ImportAccountForm />}
      </KeyboardAwareScrollView>
    </View>
  )
}
