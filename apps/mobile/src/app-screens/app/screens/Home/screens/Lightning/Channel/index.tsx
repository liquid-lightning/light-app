import { useLocalSearchParams } from 'expo-router'

import { ChannelPage } from '@/app-screens/app/components/ChannelPage'

/** One channel, or the operation opening or closing it (`channelId` takes either's id). */
export default function Channel() {
  const { channelId } = useLocalSearchParams<'/lightning/[chainId]/channel/[channelId]'>()

  return <ChannelPage id={channelId} exitHref='/' />
}
