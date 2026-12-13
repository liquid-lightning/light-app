import { hiddenAmountsStore } from '@/app-screens/app/screens/Home/hidden-amounts'
import { useFormatUnits } from '@/app-screens/app/screens/Home/hooks/use-format-units'

const HIDDEN_AMOUNT = '✦✦✦✦'

/** Formats a balance in whole units, masked while amounts are hidden. */
export function useFormatAmount() {
  const isHidden = hiddenAmountsStore.useStore(state => state.isHidden)
  const formatUnits = useFormatUnits()

  return (amountSats: string, decimals: number) =>
    isHidden ? HIDDEN_AMOUNT : formatUnits(amountSats, decimals)
}
