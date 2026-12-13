// Must precede any import of react-native-skia or react-native-webgpu,
// including transitive ones through route modules.
import '@/core/gpu/install'
// Registers the app through Expo Router; must stay last.
import 'expo-router/entry'
