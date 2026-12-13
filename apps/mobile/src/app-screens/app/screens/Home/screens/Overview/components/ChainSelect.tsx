import { useMutation } from '@tanstack/react-query'
import { Button, Select } from 'heroui-native'
import { ChevronDownIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

export function ChainSelect() {
  const { t } = useTranslation()
  const { chain, chains } = useHome()
  const selectChain = useMutation(walletMutations.selectChain())

  const onValueChange = async (chainId: string) => {
    if (chainId === chain.id) return

    try {
      await selectChain.mutateAsync({ chainId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the network. Try again.") })
    }
  }

  return (
    <Select
      presentation='dialog'
      value={{ value: chain.id, label: chain.name }}
      isDisabled={selectChain.isPending}
      onValueChange={option => {
        if (option) void onValueChange(option.value)
      }}
    >
      <Select.Trigger variant='unstyled' asChild>
        <Button
          variant='ghost'
          size='sm'
          accessibilityLabel={t('Network')}
          accessibilityValue={{ text: chain.name }}
        >
          <Button.Label>{chain.name}</Button.Label>
          <UiLucideIcon as={ChevronDownIcon} size={16} className='text-muted' />
        </Button>
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation='dialog'>
          <Select.ListLabel>{t('Network')}</Select.ListLabel>
          {chains.map(candidate => (
            <Select.Item key={candidate.id} value={candidate.id} label={candidate.name} />
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  )
}
