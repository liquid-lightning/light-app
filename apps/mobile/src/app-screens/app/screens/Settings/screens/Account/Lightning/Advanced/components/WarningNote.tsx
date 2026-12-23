import { Alert } from 'heroui-native'

/** What a parameter risks: in its sheet before it is saved, and on the page while it is set. */
export function WarningNote({ title, description }: { title: string; description: string }) {
  return (
    <Alert status='warning'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{description}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
