import { ListGroup } from 'heroui-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import {
  ConfirmationSection,
  DappProvided,
} from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { UiText } from '@/ui/UiText'

type Props = {
  title: string
  /** Marks the text as the dapp's words, not the wallet's. */
  isByDapp?: boolean
  /** Text is shown monospaced and selectable; any other node is placed as is. */
  children: ReactNode
}

/** A titled block of text a request carries, in full. */
export function TextBlock({ title, isByDapp = false, children }: Props) {
  return (
    <View className='gap-2'>
      <ConfirmationSection title={title}>
        <ListGroup.Item>
          <ListGroup.ItemContent>
            {(() => {
              if (typeof children !== 'string') return children

              return (
                <UiText variant='body-medium' className='font-mono' selectable>
                  {children}
                </UiText>
              )
            })()}
          </ListGroup.ItemContent>
        </ListGroup.Item>
      </ConfirmationSection>
      {isByDapp && <DappProvided className='self-start' />}
    </View>
  )
}
