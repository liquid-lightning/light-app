import { Alert } from 'heroui-native'

type Props = {
  message: string
  /** Which of several it was, over the message. */
  subject?: string
}

/** Why a submitted action failed, under its form or review; the caller words it. */
export function MutationErrorAlert({ message, subject }: Props) {
  return (
    <Alert status='danger'>
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{subject ?? message}</Alert.Title>
        {subject !== undefined && <Alert.Description>{message}</Alert.Description>}
      </Alert.Content>
    </Alert>
  )
}
