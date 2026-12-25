import type { AssetId } from '@repo/wallet-core'
import type { BottomSheetRef } from 'heroui-native'
import { type ReactNode, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'

import { type AssetOption, AssetSearchSheet } from './AssetSearchSheet'

type Props = {
  assets: readonly AssetOption[]
  /** Undefined while none is picked. */
  value: AssetId | undefined
  onChange: (assetId: AssetId) => void
  /** The list is up as the page opens, for a step that starts with it. */
  opensOnMount?: boolean
  /** What opens the list, given how; undefined when there is no other asset to pick. */
  children: (open: (() => void) | undefined) => ReactNode
}

/** Picks the asset a move is in, from the same list as Home's. */
export function AssetSelect({ assets, value, onChange, opensOnMount = false, children }: Props) {
  const sheetRef = useRef<BottomSheetRef>(null)
  const [isOpen, setIsOpen] = useState(opensOnMount)

  if (assets.length <= 1) return children(undefined)

  const open = () => {
    Keyboard.dismiss()
    setIsOpen(true)
  }

  return (
    <View>
      {children(open)}
      {isOpen && (
        <AssetSearchSheet
          ref={sheetRef}
          assets={assets}
          selectedId={value}
          presentsOnMount
          onDismissed={() => setIsOpen(false)}
          onPick={assetId => {
            onChange(assetId)
            void sheetRef.current?.dismiss()
          }}
        />
      )}
    </View>
  )
}
