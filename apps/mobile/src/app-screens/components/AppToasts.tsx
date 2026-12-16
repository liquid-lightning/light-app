import { type ToastVariant, useToast } from 'heroui-native'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { emitter, type ToastPayload } from '@/core'

const STATUS_MESSAGE_AUTO_HIDE_DURATION = 5 * 1000

/** Presents the app's feedback events (`emitter`) as toasts; mounted once by the root layout. */
export function AppToasts() {
  const { t } = useTranslation()
  const { toast } = useToast()

  // The event bus is an external emitter with no React binding: the toasts
  // follow it for as long as the root layout is mounted.
  useEffect(() => {
    const show = (payload: Partial<ToastPayload>, variant: ToastVariant) => {
      const duration = payload.opts?.duration ?? STATUS_MESSAGE_AUTO_HIDE_DURATION

      if (payload.type === 'component') {
        const { component } = payload
        if (component) toast.show({ duration, component })
        return
      }

      // Handles both explicit type:'object' and bare { message } emits from mutations
      if ('message' in payload && typeof payload.message === 'string') {
        toast.show({
          variant,
          actionLabel: t('Close'),
          label: payload.title,
          description: payload.message,
          onActionPress: ({ hide }) => hide(),
          duration,
        })
      }
    }

    const unsubscribes = [
      emitter.on('success', payload => show(payload, 'success')),
      emitter.on('warning', payload => show(payload, 'warning')),
      emitter.on('error', payload => show(payload, 'danger')),
      emitter.on('info', payload => show(payload, 'default')),
    ]

    return () => unsubscribes.forEach(unsubscribe => unsubscribe())
  }, [t, toast])

  return null
}
