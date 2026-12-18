import { useLocalSearchParams } from 'expo-router'

/**
 * The `assetId` search param Home's screens preselect or filter an asset by.
 * A deep link may put anything there: only a single non-empty value counts;
 * each screen then checks it names an asset it lists.
 */
export function useAssetIdParam(): string | undefined {
  const { assetId } = useLocalSearchParams<{ assetId?: string | string[] }>()

  return typeof assetId === 'string' && assetId !== '' ? assetId : undefined
}
