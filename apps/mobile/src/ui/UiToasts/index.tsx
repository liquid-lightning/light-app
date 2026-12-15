import { ToastComponentProps, ToastVariant, useToast } from 'heroui-native'
import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

// import Toast from 'react-native-toast-message'
import { emitter } from '@/core'

const STATUS_MESSAGE_AUTO_HIDE_DURATION = 5 * 1000

export type DefaultToastPayload = {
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
  | { type: 'component'; component: (props: ToastComponentProps) => React.ReactElement }
)

export default function UiToasts() {
  const { t } = useTranslation()
  const { toast } = useToast()

  const showAppToast = (payload?: Partial<DefaultToastPayload>, variant?: ToastVariant) => {
    if (payload?.type === 'component') {
      toast.show({
        duration: payload?.opts?.duration ?? STATUS_MESSAGE_AUTO_HIDE_DURATION,
        component: props => payload.component?.(props) ?? <></>,
      })
      return
    }

    // Handles both explicit type:'object' and bare { message } emits from mutations
    if (payload && 'message' in payload && typeof payload.message === 'string') {
      toast.show({
        variant,
        actionLabel: t('Close'),
        label: payload.title,
        description: payload.message,
        onActionPress: ({ hide }) => hide(),
        duration: payload?.opts?.duration ?? STATUS_MESSAGE_AUTO_HIDE_DURATION,
      })
      return
    }
  }

  useEffect(() => {
    const unsubs = [
      emitter.on('success', e => showAppToast(e, 'success')),
      emitter.on('warning', e => showAppToast(e, 'warning')),
      emitter.on('error', e => showAppToast(e, 'danger')),
      emitter.on('info', e => showAppToast(e, 'default')),
    ]

    return () => unsubs.forEach(unsub => unsub())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <></>
}
