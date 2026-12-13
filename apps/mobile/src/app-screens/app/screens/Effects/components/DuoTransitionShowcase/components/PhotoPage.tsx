import { Image } from 'expo-image'
import { StyleSheet, View } from 'react-native'

type PhotoPageProps = {
  uri: string
  /** Called once the photo is on screen, so the carousel recaptures the page. */
  onDisplay: () => void
}

export function PhotoPage({ uri, onDisplay }: PhotoPageProps) {
  return (
    <View className='bg-surface flex-1'>
      <Image
        source={uri}
        contentFit='cover'
        cachePolicy='memory-disk'
        onDisplay={onDisplay}
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}
