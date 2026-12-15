import type { LightningScope, LightningStatus } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'

import { useLightningErrorMessage } from './use-lightning-error-message'

// The first active read is connecting to the service: light-app's "Connecting…".
const CONNECTING: LightningStatus = { state: 'connecting' }

/** The node's state as the app shows it. */
export type LightningNodeStatus = {
  /** Undefined only when the first read failed; `failure` says why. */
  status: LightningStatus | undefined
  /** Why the node is offline, in the user's terms; null while it is not. */
  failure: string | null
  /** Reads the active status again, light-app's tap to reconnect. */
  reconnect: () => void
  isReconnecting: boolean
}

/**
 * The node's state where the user looks at the node (it reads the active
 * status, which connects and wakes it), as light-app shows it: the status for
 * the chip and the wait, "Connecting…" while the first read runs, and why it
 * is offline. The caller lays them out.
 */
export function useLightningNodeStatus(scope: LightningScope): LightningNodeStatus {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()
  const query = useQuery(lightningQueries.status(scope, 'active'))
  const { data } = query

  const status = data ?? (query.isError ? undefined : CONNECTING)

  const failure = (() => {
    if (data?.state === 'failed') return errorMessage.ofFailure(data.code)
    if (!data && query.isError) {
      return errorMessage.ofError(query.error, t("Couldn't reach your Lightning node."))
    }

    return null
  })()

  return {
    status,
    failure,
    reconnect: () => void query.refetch(),
    isReconnecting: query.isFetching,
  }
}
