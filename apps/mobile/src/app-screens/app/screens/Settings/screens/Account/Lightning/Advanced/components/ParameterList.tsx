import { BottomSheet, type BottomSheetRef, ListGroup, Separator } from 'heroui-native'
import { CirclePlusIcon, PlusIcon } from 'lucide-react-native'
import { Fragment, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EditableFactRow } from '@/app-screens/app/components/EditableFact'
import { DetailList } from '@/common/DetailList'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

/** Closes the sheet, then applies the change: the rows never move under an open sheet. */
export type CloseWith = (change: () => void) => void

/** One of the node's own parameters. */
export type Parameter = {
  key: string
  label: string
  /** What it does, in one line, read before it is chosen. */
  description: string
  /** As its row shows it; null while it is left to the node. */
  value: string | null
  /** What it risks, on the page while it is set. */
  warning?: ReactNode
  /** What sets it, in the sheet. */
  renderForm: (closeWith: CloseWith) => ReactNode
}

type Props = {
  parameters: Parameter[]
  isDisabled: boolean
  /** The facts always shown, before the added ones. */
  children: ReactNode
}

/** What the parameter does, and what sets it. */
function ParameterSetter({
  parameter: { description, renderForm },
  closeWith,
}: {
  parameter: Parameter
  closeWith: CloseWith
}) {
  return (
    <>
      <UiText variant='body-medium' className='text-muted'>
        {description}
      </UiText>
      {renderForm(closeWith)}
    </>
  )
}

/**
 * The parameters the person set, as facts to change, and a way to add the others. Those left to
 * the node take no place: the page stays the ordinary payment or invoice until one is added.
 */
export function ParameterList({ parameters, isDisabled, children }: Props) {
  const { t } = useTranslation()
  const sheetRef = useRef<BottomSheetRef>(null)
  const changeRef = useRef<(() => void) | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  // The parameter the sheet sets; null: it lists the ones to add.
  const [openKey, setOpenKey] = useState<string | null>(null)

  const set = parameters.filter(({ value }) => value !== null)
  const unset = parameters.filter(({ value }) => value === null)
  const opened = parameters.find(({ key }) => key === openKey)

  const open = (key: string | null) => {
    setOpenKey(key)
    setIsOpen(true)
  }

  const closeWith: CloseWith = change => {
    changeRef.current = change
    sheetRef.current?.dismiss().catch(() => {})
  }

  const onClosed = () => {
    const change = changeRef.current

    changeRef.current = null
    setIsOpen(false)
    change?.()
  }

  return (
    <>
      <DetailList>
        {children}
        {set.map(({ key, label, value }) => (
          <EditableFactRow
            key={key}
            label={label}
            value={value ?? ''}
            isDisabled={isDisabled}
            onPress={() => open(key)}
          />
        ))}
        {unset.length > 0 && (
          <UiListGroupPressableItem isDisabled={isDisabled} onPress={() => open(null)}>
            <ListGroup.ItemPrefix>
              <UiLucideIcon as={CirclePlusIcon} size={20} className='text-accent' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle className='text-accent'>
                {t('Add a parameter')}
              </ListGroup.ItemTitle>
            </ListGroup.ItemContent>
          </UiListGroupPressableItem>
        )}
      </DetailList>

      {set.map(({ key, warning }) => (
        <Fragment key={key}>{warning}</Fragment>
      ))}

      {isOpen && (
        <BottomSheet ref={sheetRef} initialDetentIndex={0} onDidDismiss={onClosed}>
          <BottomSheet.Content>
            <BottomSheet.Body className='gap-4'>
              <BottomSheet.Title>{opened?.label ?? t('Add a parameter')}</BottomSheet.Title>
              {opened && <ParameterSetter parameter={opened} closeWith={closeWith} />}
              {!opened && (
                <ListGroup>
                  {unset.map(({ key, label, description }, index) => (
                    <Fragment key={key}>
                      {index > 0 && <Separator />}
                      <UiListGroupPressableItem onPress={() => setOpenKey(key)}>
                        <ListGroup.ItemContent>
                          <ListGroup.ItemTitle>{label}</ListGroup.ItemTitle>
                          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
                        </ListGroup.ItemContent>
                        <ListGroup.ItemSuffix>
                          <UiLucideIcon as={PlusIcon} size={18} className='text-muted' />
                        </ListGroup.ItemSuffix>
                      </UiListGroupPressableItem>
                    </Fragment>
                  ))}
                </ListGroup>
              )}
            </BottomSheet.Body>
          </BottomSheet.Content>
        </BottomSheet>
      )}
    </>
  )
}
