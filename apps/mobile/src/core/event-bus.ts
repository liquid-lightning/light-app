import Emittery from 'emittery'
import type { ToastComponentProps } from 'heroui-native'
import type { ReactElement, ReactNode } from 'react'

/** What a feedback event carries for the toast that presents it. */
export type ToastPayload = {
  opts?: {
    duration?: number
  }
} & (
  | {
      type: 'object'
      title: string
      message: string
      icon: () => ReactNode
    }
  | { type: 'component'; component: (props: ToastComponentProps) => ReactElement }
)

export const emitter = new Emittery<{
  error: Partial<ToastPayload>
  warning: Partial<ToastPayload>
  success: Partial<ToastPayload>
  info: Partial<ToastPayload>
}>()
