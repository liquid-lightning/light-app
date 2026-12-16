import type { LightningAvailability, LightningScope, LightningStatus } from '@repo/wallet-core'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

import { lightningQueries } from '@/api/modules/lightning'

/**
 * Whether Lightning shows for one scope, from the chain's availability and the
 * node's passive status: the gate `useLightning` and `useLightningChains` share.
 */
export function lightningGate(
  availability: UseQueryResult<LightningAvailability>,
  status: UseQueryResult<LightningStatus>,
) {
  const isAvailable = availability.data?.available === true

  return {
    /** Undefined until read. */
    availability: availability.data,
    /** `off` / `asleep` / `starting` / `waking` / `failed` / `on`; undefined until read or when unavailable. */
    status: status.data,
    isAvailable,
    isTestNetwork: availability.data?.available === true && availability.data.isTestNetwork,
    /** Available and enabled: the gate every Lightning surface but Enable sits behind. */
    isEnabled: isAvailable && status.data !== undefined && status.data.state !== 'off',
    /** Still reading whether Lightning shows. */
    isPending: availability.isPending || (isAvailable && status.isPending),
    /**
     * Reading whether Lightning shows failed (not a node failure, which is a
     * status): neither shown nor hidden until `retry` reads it.
     */
    error:
      (availability.data === undefined ? availability.error : null) ??
      (isAvailable && status.data === undefined ? status.error : null),
    retry: () => {
      if (availability.isError) void availability.refetch()
      if (status.isError) void status.refetch()
    },
  }
}

/**
 * Whether Lightning shows for the scope, from the network's availability and
 * the node's passive status (which never wakes it). Lightning stays invisible
 * unless the network has a service and the account enabled it; only the
 * Enable entry in the account's settings shows before that.
 */
export function useLightning(scope: LightningScope) {
  const availability = useQuery(lightningQueries.availability(scope))
  const status = useQuery({
    ...lightningQueries.status(scope, 'passive'),
    enabled: availability.data?.available === true,
  })

  return lightningGate(availability, status)
}
