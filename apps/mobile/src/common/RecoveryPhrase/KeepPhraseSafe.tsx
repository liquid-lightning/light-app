import { useTranslation } from 'react-i18next'

import { UiText } from '@/ui/UiText'

/** What a page showing a recovery phrase says first; its text parts, inside a `UiText`. */
export function KeepPhraseSafe() {
  const { t } = useTranslation()

  return (
    <>
      {t('Keep this recovery phrase safe, offline if possible.')}{' '}
      <UiText variant='body-medium' className='text-foreground'>
        {t('Anyone with the phrase controls the funds.')}
      </UiText>
    </>
  )
}
