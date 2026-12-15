import { useFormatUnits } from '@/helpers/use-format-units'
import { HIDDEN_AMOUNT, hiddenAmountsStore } from '@/store/modules/hidden-amounts'

/** Formats a balance in whole units, masked while amounts are hidden. */
export function useFormatAmount() {
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatUnits = useFormatUnits()

  return (amountSats: string, decimals: number) =>
    isHidden ? HIDDEN_AMOUNT : formatUnits(amountSats, decimals)
}
