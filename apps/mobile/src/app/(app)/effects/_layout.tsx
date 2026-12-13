import { Stack } from 'expo-router'

export default function EffectsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name='index' />
      <Stack.Screen name='[effectId]' options={{ animation: 'fade' }} />
    </Stack>
  )
}
