import type { AssetId } from '@repo/wallet-core'
import type { BottomSheetRef } from 'heroui-native'
import { type ReactNode, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'

import { type AssetOption, AssetSearchSheet } from './AssetSearchSheet'

type Props = {
  assets: readonly AssetOption[]
  value: AssetId
  onChange: (assetId: AssetId) => void
  /** What opens the list, given how; undefined when there is no other asset to pick. */
  children: (open: (() => void) | undefined) => ReactNode
}

/** Picks the asset a move is in, from the same list as Home's. */
export function AssetSelect({ assets, value, onChange, children }: Props) {
  const sheetRef = useRef<BottomSheetRef>(null)
  const [isOpen, setIsOpen] = useState(false)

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
