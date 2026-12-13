import { useTranslation } from 'react-i18next'

import { UiPageContainer, UiPageContent } from '@/ui/UiPageContainer'
import { UiText } from '@/ui/UiText'

export default function Home() {
  const { t } = useTranslation()

  return (
    <UiPageContainer>
      <UiPageContent>
        <UiText variant='title-large'>{t('Home')}</UiText>
      </UiPageContent>
    </UiPageContainer>
  )
}
