import { Alert } from 'heroui-native'

/** Why a submitted action failed, under its form or review; the caller words it. */
export function MutationErrorAlert({ message }: { message: string }) {
  return (
    <Alert status='danger'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{message}</Alert.Title>
      </Alert.Content>
    </Alert>
  )
}
